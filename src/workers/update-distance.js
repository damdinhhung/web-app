const { Client } = require('pg');
require('dotenv').config({ path: '.env.local' });

const connectionString = `postgresql://postgres:Nghianguyen%40123@db.rztpyfbhnpussqkxqjom.supabase.co:5432/postgres`;

const sql = `
  -- Thêm cột distance_type vào bảng races nếu chưa có
  ALTER TABLE races ADD COLUMN IF NOT EXISTS distance_type TEXT;

  -- Cập nhật dữ liệu phân loại cự ly
  UPDATE races 
  SET distance_type = 
    CASE 
      WHEN race_name ILIKE '%Marathon%' OR race_name ILIKE '%Runs%' THEN 'other'
      WHEN race_name ILIKE '%70.3%' THEN '70.3'
      ELSE '140.6'
    END;
`;

async function updateDb() {
  const client = new Client({ connectionString });
  try {
    await client.connect();
    console.log('Adding distance_type column and categorizing existing races...');
    const res = await client.query(sql);
    console.log('Database updated successfully!');
  } catch (err) {
    console.error('Error updating db:', err);
  } finally {
    await client.end();
  }
}

updateDb();
