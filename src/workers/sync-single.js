const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Lấy tham số từ dòng lệnh
const TARGET_CONTACT_ID = process.argv[2];
const YEAR = process.argv[3] || 2024;

if (!TARGET_CONTACT_ID) {
  console.error("Vui lòng cung cấp Contact ID.");
  process.exit(1);
}

async function syncSingleAthlete() {
  console.log(`\n--- SYNCING: Athlete ${TARGET_CONTACT_ID} for Year ${YEAR} ---`);
  
  const url = `https://labs-v2.competitor.com/api/seasonpoints?season=${YEAR}%20Overall&contact=${TARGET_CONTACT_ID}`;
  const response = await fetch(url);
  const result = await response.json();
  const seasonPoints = result.resultsJson?.value || [];

  if (seasonPoints.length === 0) {
    console.log("No results found for this year.");
    return;
  }

  // Upsert athlete first
  const athleteName = seasonPoints[0]?._wtc_contactid_value_formatted || "Athlete";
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
        source_rank_id: res.wtc_seasonpointid || res.wtc_resultid,
        time_in_seconds: res.wtc_finishtime || 0,
        points: res.wtc_points || 0,
        rank_in_category: res.wtc_finishrankgroup || null,
        rank_overall: res.wtc_finishrankoverall || null,
        swim_time: res.wtc_swimtime || null,
        bike_time: res.wtc_biketime || null,
        run_time: res.wtc_runtime || null
      }, { onConflict: 'athlete_id, race_id' });
    }
  }
  console.log(`Successfully synced results for ${athleteName}.`);
}

syncSingleAthlete();
