const { Client } = require('pg');
require('dotenv').config({ path: '.env.local' });

const connectionString = `postgresql://postgres:Nghianguyen%40123@db.rztpyfbhnpussqkxqjom.supabase.co:5432/postgres`;

const sql = `
-- Cập nhật bảng athletes
ALTER TABLE athletes ADD COLUMN IF NOT EXISTS ironman_contact_id TEXT UNIQUE;

-- Cập nhật bảng races
ALTER TABLE races ADD COLUMN IF NOT EXISTS ironman_event_id TEXT UNIQUE;

-- Cập nhật bảng results
ALTER TABLE results ADD COLUMN IF NOT EXISTS swim_time TEXT;
ALTER TABLE results ADD COLUMN IF NOT EXISTS bike_time TEXT;
ALTER TABLE results ADD COLUMN IF NOT EXISTS run_time TEXT;
ALTER TABLE results ADD COLUMN IF NOT EXISTS t1_time TEXT;
ALTER TABLE results ADD COLUMN IF NOT EXISTS t2_time TEXT;
ALTER TABLE results ADD COLUMN IF NOT EXISTS swim_rank INTEGER;
ALTER TABLE results ADD COLUMN IF NOT EXISTS bike_rank INTEGER;
ALTER TABLE results ADD COLUMN IF NOT EXISTS run_rank INTEGER;
`;

async function updateSchema() {
  const client = new Client({ connectionString });
  try {
    await client.connect();
    console.log('Updating database schema with detailed fields...');
    await client.query(sql);
    console.log('Database schema updated successfully!');
  } catch (err) {
    console.error('Error updating schema:', err);
  } finally {
    await client.end();
  }
}

updateSchema();
