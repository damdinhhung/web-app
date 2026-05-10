const { Client } = require('pg');
require('dotenv').config({ path: '.env.local' });

const connectionString = `postgresql://postgres:Nghianguyen%40123@db.rztpyfbhnpussqkxqjom.supabase.co:5432/postgres`;

const sql = `
ALTER TABLE results ADD CONSTRAINT unique_source_rank_id UNIQUE (source_rank_id);
`;

async function fix() {
  const client = new Client({ connectionString });
  try {
    await client.connect();
    console.log('Fixing schema: Adding UNIQUE constraint to results(source_rank_id)...');
    await client.query(sql);
    console.log('Fixed!');
  } catch (err) {
    console.error('Error fixing schema:', err);
  } finally {
    await client.end();
  }
}

fix();
