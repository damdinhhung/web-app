const { Client } = require('pg');
require('dotenv').config({ path: '.env.local' });

const connectionString = `postgresql://postgres:Nghianguyen%40123@db.rztpyfbhnpussqkxqjom.supabase.co:5432/postgres`;

const sql = `
  CREATE OR REPLACE VIEW best_results_view AS
  SELECT DISTINCT ON (r.athlete_id, rc.distance_type)
    r.id,
    r.athlete_id,
    r.race_id,
    r.time_converted,
    r.time_in_seconds,
    r.swim_time,
    r.bike_time,
    r.run_time,
    rc.distance_type,
    rc.race_name,
    rc.race_year,
    a.full_name,
    a.gender,
    a.country_code
  FROM results r
  JOIN races rc ON r.race_id = rc.id
  JOIN athletes a ON r.athlete_id = a.id
  WHERE r.time_in_seconds > 0 AND rc.distance_type != 'other'
  ORDER BY r.athlete_id, rc.distance_type, r.time_in_seconds ASC;
`;

async function createView() {
  const client = new Client({ connectionString });
  try {
    await client.connect();
    console.log('Creating best_results_view...');
    await client.query(sql);
    console.log('View created successfully!');
  } catch (err) {
    console.error('Error creating view:', err);
  } finally {
    await client.end();
  }
}

createView();
