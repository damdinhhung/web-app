const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const CONTACT_ID = 'E9D4B55A-485C-49A5-9BBC-876E7F000928';

async function checkData() {
  console.log(`Checking data in Supabase for ContactId: ${CONTACT_ID}...`);

  // 1. Get Athlete
  const { data: athlete, error: aError } = await supabase
    .from('athletes')
    .select('*')
    .eq('ironman_contact_id', CONTACT_ID)
    .single();

  if (aError || !athlete) {
    console.error('Athlete not found in database:', aError);
    return;
  }

  console.log('--- Athlete Found ---');
  console.log(`Name: ${athlete.full_name}`);
  console.log(`ID: ${athlete.id}`);

  // 2. Get Results and Race info
  const { data: results, error: rError } = await supabase
    .from('results')
    .select(`
      *,
      races (
        race_name,
        race_year
      )
    `)
    .eq('athlete_id', athlete.id);

  if (rError) {
    console.error('Error fetching results:', rError);
    return;
  }

  console.log(`\n--- Found ${results.length} results ---`);
  results.forEach((res, i) => {
    console.log(`\n[Result ${i+1}]`);
    console.log(`Race: ${res.races.race_name} (${res.races.race_year})`);
    console.log(`Total Time: ${res.time_converted}`);
    console.log(`Swim Time: ${res.swim_time}`);
    console.log(`Bike Time: ${res.bike_time}`);
    console.log(`Run Time: ${res.run_time}`);
    console.log(`T1: ${res.t1_time}, T2: ${res.t2_time}`);
    console.log(`Age Group Rank: ${res.age_group_rank}`);
    console.log(`Points: ${res.points}`);
  });
}

checkData();
