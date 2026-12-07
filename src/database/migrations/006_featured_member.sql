-- Membro destaque do mes
CREATE TABLE IF NOT EXISTS featured_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID REFERENCES chapters(id),
  member_id UUID REFERENCES members(id),
  month INT NOT NULL,
  year INT NOT NULL,
  points_earned INT DEFAULT 0,
  rides_count INT DEFAULT 0,
  events_count INT DEFAULT 0,
  reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(chapter_id, month, year)
);
