-- Add missing columns that the application expects

-- Events: add cover_url, meeting_point, event_time columns
ALTER TABLE events ADD COLUMN IF NOT EXISTS cover_url TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS meeting_point VARCHAR(200);
ALTER TABLE events ADD COLUMN IF NOT EXISTS event_time VARCHAR(10);
