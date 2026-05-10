const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const YEAR = 2025;
const TARGET_CONTACT_ID = 'E9D4B55A-485C-49A5-9BBC-876E7F000928';

async function syncSingleAthlete() {
  console.log(`\n--- TEST SYNC: Athlete ${TARGET_CONTACT_ID} ---`);
  
  const url = `https://labs-v2.competitor.com/api/seasonpoints?season=${YEAR}%20Overall&contact=${TARGET_CONTACT_ID}`;
  const response = await fetch(url);
  const result = await response.json();
  const seasonPoints = result.resultsJson?.value || [];

  // Upsert athlete first
  const athleteName = seasonPoints[0]?._wtc_contactid_value_formatted || "Test Athlete";
  const { data: athlete } = await supabase.from('athletes').upsert({
    full_name: athleteName,
    ironman_contact_id: TARGET_CONTACT_ID,
    country_code: 'VN'
  }, { onConflict: 'ironman_contact_id' }).select().single();

  for (const season of seasonPoints) {
    const raceResults = season.wtc_seasonpoints_result || [];
    for (const res of raceResults) {
      const raceName = res['_wtc_eventid_value_formatted'];
      const eventId = res['_wtc_eventid_value'];
      
      const { data: newRace } = await supabase.from('races').upsert({
        race_name: raceName,
        race_year: YEAR,
        brand: 'Ironman',
        ironman_event_id: eventId
      }, { onConflict: 'ironman_event_id' }).select().single();

      await supabase.from('results').upsert({
        athlete_id: athlete.id,
        race_id: newRace.id,
        source_rank_id: res.wtc_seasonpointid,
        time_converted: res.wtc_finishtimeformatted,
        time_in_seconds: res.wtc_finishtime,
        points: res.wtc_points,
        age_group_rank: res.wtc_finishrankgroup,
        gender_rank: res.wtc_finishrankgender,
        swim_time: res.wtc_swimtimeformatted,
        bike_time: res.wtc_biketimeformatted,
        run_time: res.wtc_runtimeformatted,
        t1_time: res.wtc_transition1timeformatted,
        t2_time: res.wtc_transitiontime2formatted,
        swim_rank: res.wtc_swimrankgroup,
        bike_rank: res.wtc_bikerankgroup,
        run_rank: res.wtc_runrankgroup
      }, { onConflict: 'source_rank_id' });
    }
  }
  console.log(`Sync completed for ${athleteName}. Now querying Supabase...`);

  // Verify by querying
  const { data: finalData } = await supabase
    .from('results')
    .select(`*, races(*), athletes(*)`)
    .eq('athlete_id', athlete.id);

  console.log(JSON.stringify(finalData, null, 2));
}

syncSingleAthlete();
