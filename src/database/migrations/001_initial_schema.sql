-- ============================================
-- CICATRIZ MC - Migration 001: Schema Inicial
-- ============================================

-- Extensoes
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================
-- ENUM TYPES
-- ============================================

CREATE TYPE member_status AS ENUM ('interessado', 'convidado', 'prospect', 'membro', 'suspenso', 'inativo', 'expulso');
CREATE TYPE chapter_type AS ENUM ('mae', 'local');
CREATE TYPE payment_status AS ENUM ('pendente', 'pago', 'atrasado', 'cancelado', 'estornado');
CREATE TYPE expense_status AS ENUM ('pendente', 'aprovado_tesoureiro', 'aprovado_diretor', 'rejeitado', 'pago');
CREATE TYPE expense_category AS ENUM ('material', 'eventos', 'combustivel', 'sede', 'alimentacao', 'administrativo', 'coletes_patches', 'outros');
CREATE TYPE event_type AS ENUM ('passeio', 'reuniao', 'confraternizacao', 'assembleia', 'outro');
CREATE TYPE post_type AS ENUM ('texto', 'foto', 'video');
CREATE TYPE notification_type AS ENUM ('pagamento', 'evento', 'comunicado', 'social', 'sistema');

-- ============================================
-- CHAPTERS (Capitulos)
-- ============================================

CREATE TABLE chapters (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(100) NOT NULL,
  type chapter_type NOT NULL DEFAULT 'local',
  city VARCHAR(100),
  state VARCHAR(2),
  founded_at DATE,
  logo_url TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- ROLES (Cargos)
-- ============================================

CREATE TABLE roles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(50) NOT NULL,
  slug VARCHAR(50) NOT NULL UNIQUE,
  level INTEGER NOT NULL DEFAULT 100,
  description TEXT,
  permissions JSONB DEFAULT '{}',
  is_national BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- MEMBERS (Membros)
-- ============================================

CREATE TABLE members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  chapter_id UUID REFERENCES chapters(id),
  role_id UUID REFERENCES roles(id),

  -- Auth
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,

  -- Dados pessoais
  full_name VARCHAR(200) NOT NULL,
  nickname VARCHAR(100),
  phone VARCHAR(20),
  cpf VARCHAR(14) UNIQUE,
  birth_date DATE,
  blood_type VARCHAR(5),

  -- Moto
  motorcycle_brand VARCHAR(100),
  motorcycle_model VARCHAR(100),
  motorcycle_year INTEGER,
  motorcycle_plate VARCHAR(10),
  motorcycle_color VARCHAR(50),

  -- Contato de emergencia
  emergency_name VARCHAR(200),
  emergency_phone VARCHAR(20),
  emergency_relation VARCHAR(50),

  -- Sistema
  avatar_url TEXT,
  status member_status DEFAULT 'interessado',
  joined_at DATE,
  suspended_until DATE,
  suspension_reason TEXT,
  warnings INTEGER DEFAULT 0,
  conduct_signed BOOLEAN DEFAULT false,
  conduct_signed_at TIMESTAMP WITH TIME ZONE,

  -- Asaas
  asaas_customer_id VARCHAR(100),

  -- Meta
  last_login TIMESTAMP WITH TIME ZONE,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_members_chapter ON members(chapter_id);
CREATE INDEX idx_members_status ON members(status);
CREATE INDEX idx_members_email ON members(email);

-- ============================================
-- SESSIONS
-- ============================================

CREATE TABLE "session" (
  "sid" VARCHAR NOT NULL COLLATE "default",
  "sess" JSON NOT NULL,
  "expire" TIMESTAMP(6) NOT NULL,
  PRIMARY KEY ("sid")
);
CREATE INDEX idx_session_expire ON session(expire);

-- ============================================
-- CONTRIBUTIONS (Mensalidades / Boletos)
-- ============================================

CREATE TABLE contributions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  chapter_id UUID REFERENCES chapters(id),

  reference_month VARCHAR(7) NOT NULL, -- '2026-12'
  amount DECIMAL(10,2) NOT NULL,
  due_date DATE NOT NULL,
  paid_at TIMESTAMP WITH TIME ZONE,

  -- Asaas
  asaas_payment_id VARCHAR(100),
  asaas_invoice_url TEXT,
  asaas_boleto_url TEXT,
  asaas_pix_qrcode TEXT,
  asaas_pix_payload TEXT,

  status payment_status DEFAULT 'pendente',
  payment_method VARCHAR(20),

  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_contributions_member ON contributions(member_id);
CREATE INDEX idx_contributions_month ON contributions(reference_month);
CREATE INDEX idx_contributions_status ON contributions(status);

-- ============================================
-- EXPENSES (Despesas)
-- ============================================

CREATE TABLE expenses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  chapter_id UUID REFERENCES chapters(id),
  created_by UUID NOT NULL REFERENCES members(id),
  approved_by_treasure UUID REFERENCES members(id),
  approved_by_director UUID REFERENCES members(id),

  description TEXT NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  category expense_category NOT NULL,
  status expense_status DEFAULT 'pendente',

  receipt_url TEXT,
  receipt_key TEXT,

  event_id UUID,

  paid_at DATE,
  rejected_reason TEXT,
  notes TEXT,

  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_expenses_chapter ON expenses(chapter_id);
CREATE INDEX idx_expenses_category ON expenses(category);
CREATE INDEX idx_expenses_status ON expenses(status);

-- ============================================
-- BUDGETS (Orcamentos por Categoria)
-- ============================================

CREATE TABLE budgets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  chapter_id UUID REFERENCES chapters(id),
  category expense_category NOT NULL,
  monthly_limit DECIMAL(10,2) NOT NULL,
  reference_month VARCHAR(7) NOT NULL,
  alert_sent BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(chapter_id, category, reference_month)
);

-- ============================================
-- CASH FLOW (Fluxo de Caixa - entradas e saidas)
-- ============================================

CREATE TABLE cash_flow (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  chapter_id UUID REFERENCES chapters(id),
  type VARCHAR(10) NOT NULL CHECK (type IN ('entrada', 'saida')),
  amount DECIMAL(10,2) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(50),
  reference_id UUID,
  reference_type VARCHAR(50),
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_by UUID REFERENCES members(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_cashflow_chapter ON cash_flow(chapter_id);
CREATE INDEX idx_cashflow_date ON cash_flow(date);
CREATE INDEX idx_cashflow_type ON cash_flow(type);

-- ============================================
-- EVENTS (Eventos / Passeios)
-- ============================================

CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  chapter_id UUID REFERENCES chapters(id),
  created_by UUID NOT NULL REFERENCES members(id),

  title VARCHAR(200) NOT NULL,
  description TEXT,
  type event_type DEFAULT 'passeio',

  start_date TIMESTAMP WITH TIME ZONE NOT NULL,
  end_date TIMESTAMP WITH TIME ZONE,
  location_name VARCHAR(200),
  location_address TEXT,
  location_lat DECIMAL(10,7),
  location_lng DECIMAL(10,7),

  route_map_url TEXT,
  estimated_km DECIMAL(8,1),

  max_participants INTEGER,
  cost_per_person DECIMAL(10,2),
  budget_goal DECIMAL(10,2),

  weather_alert TEXT,
  is_mandatory BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,

  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_events_chapter ON events(chapter_id);
CREATE INDEX idx_events_date ON events(start_date);

-- ============================================
-- EVENT ATTENDANCE (Presenca em Eventos)
-- ============================================

CREATE TABLE event_attendance (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,

  confirmed BOOLEAN DEFAULT false,
  confirmed_at TIMESTAMP WITH TIME ZONE,
  checked_in BOOLEAN DEFAULT false,
  checked_in_at TIMESTAMP WITH TIME ZONE,
  checkin_method VARCHAR(20),

  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(event_id, member_id)
);

-- ============================================
-- POSTS (Rede Social Interna)
-- ============================================

CREATE TABLE posts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  author_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  chapter_id UUID REFERENCES chapters(id),

  content TEXT,
  type post_type DEFAULT 'texto',

  media_url TEXT,
  media_key TEXT,
  media_thumbnail_url TEXT,

  is_pinned BOOLEAN DEFAULT false,
  is_board_post BOOLEAN DEFAULT false,
  event_id UUID REFERENCES events(id),

  likes_count INTEGER DEFAULT 0,
  comments_count INTEGER DEFAULT 0,

  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_posts_author ON posts(author_id);
CREATE INDEX idx_posts_chapter ON posts(chapter_id);
CREATE INDEX idx_posts_created ON posts(created_at DESC);

-- ============================================
-- POST LIKES
-- ============================================

CREATE TABLE post_likes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(post_id, member_id)
);

-- ============================================
-- COMMENTS (Comentarios)
-- ============================================

CREATE TABLE comments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_comments_post ON comments(post_id);

-- ============================================
-- COMMUNICATIONS (Convocatorias / Comunicados)
-- ============================================

CREATE TABLE communications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  chapter_id UUID REFERENCES chapters(id),
  author_id UUID NOT NULL REFERENCES members(id),

  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  type VARCHAR(30) DEFAULT 'comunicado',
  priority VARCHAR(10) DEFAULT 'normal',

  requires_confirmation BOOLEAN DEFAULT false,

  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- COMMUNICATION READS (Confirmacao de Leitura)
-- ============================================

CREATE TABLE communication_reads (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  communication_id UUID NOT NULL REFERENCES communications(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  read_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(communication_id, member_id)
);

-- ============================================
-- POLLS (Enquetes)
-- ============================================

CREATE TABLE polls (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  chapter_id UUID REFERENCES chapters(id),
  author_id UUID NOT NULL REFERENCES members(id),
  question TEXT NOT NULL,
  options JSONB NOT NULL DEFAULT '[]',
  ends_at TIMESTAMP WITH TIME ZONE,
  is_anonymous BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE poll_votes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  poll_id UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  option_index INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(poll_id, member_id)
);

-- ============================================
-- MEETING MINUTES (Atas de Reuniao)
-- ============================================

CREATE TABLE meeting_minutes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  chapter_id UUID REFERENCES chapters(id),
  event_id UUID REFERENCES events(id),
  author_id UUID NOT NULL REFERENCES members(id),
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  attendees UUID[] DEFAULT '{}',
  attachments JSONB DEFAULT '[]',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- NOTIFICATIONS
-- ============================================

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  type notification_type DEFAULT 'sistema',
  title VARCHAR(200) NOT NULL,
  message TEXT,
  link TEXT,
  is_read BOOLEAN DEFAULT false,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_notifications_member ON notifications(member_id);
CREATE INDEX idx_notifications_unread ON notifications(member_id, is_read) WHERE is_read = false;

-- ============================================
-- AUDIT LOG
-- ============================================

CREATE TABLE audit_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  member_id UUID REFERENCES members(id),
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50),
  entity_id UUID,
  details JSONB DEFAULT '{}',
  ip_address VARCHAR(45),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_audit_member ON audit_log(member_id);
CREATE INDEX idx_audit_action ON audit_log(action);
CREATE INDEX idx_audit_created ON audit_log(created_at DESC);

-- ============================================
-- UPDATED_AT TRIGGER
-- ============================================

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_members_updated BEFORE UPDATE ON members FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_chapters_updated BEFORE UPDATE ON chapters FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_contributions_updated BEFORE UPDATE ON contributions FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_expenses_updated BEFORE UPDATE ON expenses FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_budgets_updated BEFORE UPDATE ON budgets FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_events_updated BEFORE UPDATE ON events FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_posts_updated BEFORE UPDATE ON posts FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_meeting_minutes_updated BEFORE UPDATE ON meeting_minutes FOR EACH ROW EXECUTE FUNCTION update_updated_at();
