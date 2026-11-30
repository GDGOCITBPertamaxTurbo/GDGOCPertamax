-- Supabase Schema for Ruang Antara (Cross-Campus Study Buddy & Event News)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Student Profiles (optionally linked to Supabase Auth Google/Gmail account)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  email TEXT UNIQUE,
  password_hash TEXT,
  name TEXT NOT NULL,
  college TEXT NOT NULL CHECK (college IN ('ITB', 'PENS', 'UNAIR', 'Universitas Jember', 'ITS')),
  major TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT 'this user doesnt have any description yet',
  whatsapp TEXT DEFAULT '',
  instagram TEXT DEFAULT '',
  avatar_color TEXT DEFAULT '#0F766E',
  personality_traits TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Idempotent migration for existing deployments
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email TEXT UNIQUE;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS personality_traits TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE events DROP CONSTRAINT IF EXISTS events_category_check;
ALTER TABLE events ADD CONSTRAINT events_category_check CHECK (category IN ('Hackathon', 'Bootcamp', 'Scholarship', 'Competition'));
ALTER TABLE events ADD COLUMN IF NOT EXISTS thumbnail_url TEXT;

-- 2. Friend Requests (controls contact privacy)
CREATE TABLE IF NOT EXISTS friend_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (sender_id, receiver_id)
);

-- 3. Scraped Upcoming Events (Hackathons, Bootcamps, Scholarships, Competitions)
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Hackathon', 'Bootcamp', 'Scholarship', 'Competition')),
  registration_date TEXT NOT NULL,
  is_free BOOLEAN NOT NULL DEFAULT TRUE,
  price TEXT NOT NULL DEFAULT 'Free',
  scope TEXT NOT NULL CHECK (scope IN ('National', 'International', 'Regional')),
  mode TEXT NOT NULL CHECK (mode IN ('Online', 'Offline')),
  location_detail TEXT NOT NULL,
  source_url TEXT NOT NULL,
  source_name TEXT NOT NULL,
  scraped_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_college_major ON profiles(college, major);
CREATE INDEX IF NOT EXISTS idx_profiles_auth_user_id ON profiles(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);
CREATE INDEX IF NOT EXISTS idx_friend_requests_users ON friend_requests(sender_id, receiver_id, status);
CREATE INDEX IF NOT EXISTS idx_events_category ON events(category);
CREATE INDEX IF NOT EXISTS idx_events_scope ON events(scope);
CREATE INDEX IF NOT EXISTS idx_events_scraped_at ON events(scraped_at DESC);

GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;
GRANT ALL ON TABLE profiles, friend_requests, events TO service_role;
GRANT SELECT ON TABLE events TO anon, authenticated;
