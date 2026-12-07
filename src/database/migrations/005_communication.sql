-- Atas (meeting minutes)
CREATE TABLE IF NOT EXISTS minutes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID NOT NULL REFERENCES chapters(id),
  author_id UUID NOT NULL REFERENCES members(id),
  title VARCHAR(255) NOT NULL,
  meeting_date DATE NOT NULL,
  meeting_type VARCHAR(30) DEFAULT 'reuniao' CHECK (meeting_type IN ('reuniao', 'assembleia', 'conselho', 'extraordinaria')),
  content TEXT NOT NULL,
  attendee_ids TEXT,
  decisions TEXT,
  is_approved BOOLEAN DEFAULT false,
  approved_by UUID REFERENCES members(id),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Gamificacao
CREATE TABLE IF NOT EXISTS member_points (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES members(id),
  points INT DEFAULT 0,
  total_km DECIMAL(10,2) DEFAULT 0,
  rides_count INT DEFAULT 0,
  streak_rides INT DEFAULT 0,
  streak_payments INT DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS point_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES members(id),
  points INT NOT NULL,
  reason VARCHAR(255) NOT NULL,
  reference_type VARCHAR(50),
  reference_id UUID,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  description TEXT,
  icon VARCHAR(50) DEFAULT 'award',
  color VARCHAR(20) DEFAULT '#D4AF37',
  criteria_type VARCHAR(50) NOT NULL,
  criteria_value INT DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS member_badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES members(id),
  badge_id UUID NOT NULL REFERENCES badges(id),
  earned_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(member_id, badge_id)
);

-- Patrimonio (assets)
CREATE TABLE IF NOT EXISTS assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID NOT NULL REFERENCES chapters(id),
  name VARCHAR(255) NOT NULL,
  category VARCHAR(50) NOT NULL CHECK (category IN ('colete', 'patch', 'bandeira', 'equipamento', 'outros')),
  description TEXT,
  serial_number VARCHAR(100),
  quantity INT DEFAULT 1,
  assigned_to UUID REFERENCES members(id),
  assigned_at TIMESTAMPTZ,
  returned_at TIMESTAMPTZ,
  status VARCHAR(30) DEFAULT 'disponivel' CHECK (status IN ('disponivel', 'em_uso', 'devolvido', 'extraviado', 'danificado')),
  photo_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS asset_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  member_id UUID REFERENCES members(id),
  action VARCHAR(30) NOT NULL CHECK (action IN ('atribuido', 'devolvido', 'extraviado', 'danificado', 'registrado')),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Votacao (assembly voting)
CREATE TABLE IF NOT EXISTS votings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID NOT NULL REFERENCES chapters(id),
  author_id UUID NOT NULL REFERENCES members(id),
  title VARCHAR(255) NOT NULL,
  description TEXT,
  voting_type VARCHAR(30) DEFAULT 'assembleia' CHECK (voting_type IN ('assembleia', 'conselho', 'geral')),
  weighted BOOLEAN DEFAULT false,
  is_secret BOOLEAN DEFAULT false,
  is_closed BOOLEAN DEFAULT false,
  closes_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS voting_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  voting_id UUID NOT NULL REFERENCES votings(id) ON DELETE CASCADE,
  label VARCHAR(255) NOT NULL,
  sort_order INT DEFAULT 0
);

CREATE TABLE IF NOT EXISTS voting_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  voting_id UUID NOT NULL REFERENCES votings(id) ON DELETE CASCADE,
  option_id UUID NOT NULL REFERENCES voting_options(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id),
  weight INT DEFAULT 1,
  voted_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(voting_id, member_id)
);

-- Default badges
INSERT INTO badges (name, description, icon, color, criteria_type, criteria_value) VALUES
  ('Primeiro Ride', 'Participou do primeiro ride', 'bike', '#CD7F32', 'rides', 1),
  ('Estradeiro', '10 rides seguidos', 'road', '#C0C0C0', 'streak_rides', 10),
  ('Veterano', '25 rides completados', 'trophy', '#D4AF37', 'rides', 25),
  ('Fiel', '1 ano sem atraso nos pagamentos', 'shield-check', '#4CAF50', 'streak_payments', 12),
  ('1 Ano de Casa', 'Membro ha 1 ano', 'clock', '#CD7F32', 'tenure_years', 1),
  ('3 Anos de Casa', 'Membro ha 3 anos', 'clock', '#C0C0C0', 'tenure_years', 3),
  ('5 Anos de Casa', 'Membro ha 5 anos', 'clock', '#D4AF37', 'tenure_years', 5),
  ('10 Anos de Casa', 'Membro ha 10 anos', 'crown', '#E5E4E2', 'tenure_years', 10),
  ('Colaborador', '50 postagens no feed', 'message-circle', '#2196F3', 'posts', 50),
  ('Pontual', '6 meses pagando em dia', 'calendar-check', '#8BC34A', 'streak_payments', 6)
ON CONFLICT DO NOTHING;
