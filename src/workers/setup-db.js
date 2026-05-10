const { Client } = require('pg');
require('dotenv').config({ path: '.env.local' });

const connectionString = `postgresql://postgres:Nghianguyen%40123@db.rztpyfbhnpussqkxqjom.supabase.co:5432/postgres`;

const sql = `
-- Create athletes table
CREATE TABLE IF NOT EXISTS athletes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    email TEXT,
    country_code TEXT DEFAULT 'VN',
    gender TEXT,
    birth_year INTEGER,
    profile_merged_with UUID REFERENCES athletes(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create races table
CREATE TABLE IF NOT EXISTS races (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    race_name TEXT NOT NULL,
    race_year INTEGER NOT NULL,
    location TEXT,
    brand TEXT, -- 'Ironman', 'TriFactor'
    event_date DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create results table
CREATE TABLE IF NOT EXISTS results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    athlete_id UUID REFERENCES athletes(id) ON DELETE CASCADE,
    race_id UUID REFERENCES races(id) ON DELETE CASCADE,
    source_rank_id TEXT,
    time_converted TEXT,
    time_in_seconds INTEGER,
    points INTEGER,
    age_group TEXT,
    age_group_rank INTEGER,
    gender_rank INTEGER,
    overall_rank INTEGER,
    status TEXT DEFAULT 'FINISHER',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_athletes_full_name ON athletes(full_name);
CREATE INDEX IF NOT EXISTS idx_results_athlete_id ON results(athlete_id);
CREATE INDEX IF NOT EXISTS idx_results_race_id ON results(race_id);
`;

async function setup() {
  const client = new Client({ connectionString });
  try {
    console.log('Connecting to Supabase Postgres...');
    await client.connect();
    console.log('Connected! Executing SQL...');
    await client.query(sql);
    console.log('Database schema created successfully!');
  } catch (err) {
    console.error('Error creating database schema:', err);
  } finally {
    await client.end();
  }
}

setup();
