-- ============================================
-- Migration 002: Tabela de Advertências/Suspensões
-- ============================================

CREATE TABLE IF NOT EXISTS member_warnings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  chapter_id UUID REFERENCES chapters(id),
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  issued_by UUID NOT NULL REFERENCES members(id),

  type VARCHAR(20) NOT NULL CHECK (type IN ('verbal', 'formal', 'suspensao', 'expulsao')),
  reason TEXT NOT NULL,
  details TEXT,

  -- Para suspensão
  suspended_until DATE,

  -- Resolução
  resolved BOOLEAN DEFAULT false,
  resolved_at TIMESTAMP WITH TIME ZONE,
  resolved_by UUID REFERENCES members(id),
  resolution_notes TEXT,

  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_warnings_member ON member_warnings(member_id);
CREATE INDEX IF NOT EXISTS idx_warnings_chapter ON member_warnings(chapter_id);
CREATE INDEX IF NOT EXISTS idx_warnings_type ON member_warnings(type);
