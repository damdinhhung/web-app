const { Client } = require('pg');
require('dotenv').config({ path: '.env.local' });

const connectionString = `postgresql://postgres:Nghianguyen%40123@db.rztpyfbhnpussqkxqjom.supabase.co:5432/postgres`;

const sql = `
  DELETE FROM races WHERE race_name LIKE '%Overall';
`;

async function cleanDb() {
  const client = new Client({ connectionString });
  try {
    await client.connect();
    console.log('Cleaning up "Overall" pseudo-races and cascading results...');
    const res = await client.query(sql);
    console.log(`Deleted ${res.rowCount} "Overall" races.`);
  } catch (err) {
    console.error('Error cleaning db:', err);
  } finally {
    await client.end();
  }
}

cleanDb();
