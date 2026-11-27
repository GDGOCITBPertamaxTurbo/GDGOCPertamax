-- Supabase Schema for Ruang Antara (Cross-Campus Study Buddy, Chat & Event News)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Student Profiles
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  college TEXT NOT NULL CHECK (college IN ('ITB', 'PENS', 'UNAIR', 'Universitas Jember', 'ITS')),
  major TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT 'this user doesnt have any description yet',
  whatsapp TEXT DEFAULT '',
  instagram TEXT DEFAULT '',
  avatar_color TEXT DEFAULT '#0F766E',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Friend Requests (controls contact privacy & auto-unlocks DM)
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

-- 4. Global All-Chat Messages
CREATE TABLE IF NOT EXISTS all_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Personal DM Threads (requires acceptance if users are not yet friends)
CREATE TABLE IF NOT EXISTS direct_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (sender_id, receiver_id)
);

-- 6. Personal DM Messages
CREATE TABLE IF NOT EXISTS direct_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id UUID NOT NULL REFERENCES direct_threads(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_college_major ON profiles(college, major);
CREATE INDEX IF NOT EXISTS idx_friend_requests_users ON friend_requests(sender_id, receiver_id, status);
CREATE INDEX IF NOT EXISTS idx_events_category ON events(category);
CREATE INDEX IF NOT EXISTS idx_all_messages_created ON all_messages(created_at);
CREATE INDEX IF NOT EXISTS idx_direct_messages_thread ON direct_messages(thread_id, created_at);

GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;
GRANT ALL ON TABLE profiles, friend_requests, events, all_messages, direct_threads, direct_messages TO service_role;
