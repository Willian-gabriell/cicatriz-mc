-- Add missing columns that the application expects

-- Events: add cover_url column
ALTER TABLE events ADD COLUMN IF NOT EXISTS cover_url TEXT;

-- Posts: add media_url as TEXT if it doesn't exist (migration 001 already has it)
-- No action needed for posts

-- Ensure correct column types
-- (no-op if already correct from 001)
