const { Client } = require('pg');
require('dotenv').config({ path: '.env.local' });

const connectionString = `postgresql://postgres:Nghianguyen%40123@db.rztpyfbhnpussqkxqjom.supabase.co:5432/postgres`;

const sql = `
  -- Cho phép SELECT public cho bảng athletes
  ALTER TABLE athletes ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS "Public Read Athletes" ON athletes;
  CREATE POLICY "Public Read Athletes" ON athletes FOR SELECT USING (true);

  -- Cho phép SELECT public cho bảng races
  ALTER TABLE races ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS "Public Read Races" ON races;
  CREATE POLICY "Public Read Races" ON races FOR SELECT USING (true);

  -- Cho phép SELECT public cho bảng results
  ALTER TABLE results ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS "Public Read Results" ON results;
  CREATE POLICY "Public Read Results" ON results FOR SELECT USING (true);
`;

async function setupRls() {
  const client = new Client({ connectionString });
  try {
    await client.connect();
    console.log('Applying RLS policies...');
    await client.query(sql);
    console.log('RLS policies applied!');
  } catch (err) {
    console.error('Error applying RLS:', err);
  } finally {
    await client.end();
  }
}

setupRls();
