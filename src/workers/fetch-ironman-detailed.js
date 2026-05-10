const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const YEAR = 2025;
const COUNTRY = 'Vietnam';

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function syncAthletes() {
  console.log(`\n--- PASS 1: Syncing Athletes for ${YEAR} ---`);
  let currentPage = 1;
  const pageSize = 50;
  let totalCount = 0;

  do {
    const url = `https://labs-v2.competitor.com/api/ranks?seasonsname=${YEAR}%20Overall&country=${COUNTRY}&agegroup=All&page=${currentPage}&pageSize=${pageSize}`;
    const response = await fetch(url);
    const result = await response.json();
    const athletesData = result.resultsJson?.data || [];
    totalCount = result.resultsJson?.totalCount || 0;

    for (const item of athletesData) {
      await supabase.from('athletes').upsert({
        full_name: item.athlete,
        ironman_contact_id: item.ContactId,
        country_code: item.CountryISO2,
        gender: item.Gender
      }, { onConflict: 'ironman_contact_id' });
    }
    console.log(`Synced page ${currentPage} of athletes.`);
    currentPage++;
  } while ((currentPage - 1) * pageSize < totalCount);
}

async function syncDetailedResults() {
  console.log(`\n--- PASS 2: Syncing Detailed Results for ${YEAR} (Deep Sync) ---`);
  
  // Lấy danh sách VĐV Việt Nam có ContactId
  const { data: athletes } = await supabase
    .from('athletes')
    .select('id, full_name, ironman_contact_id')
    .not('ironman_contact_id', 'is', null);

  console.log(`Total athletes to deep sync: ${athletes.length}`);

  for (const athlete of athletes) {
    console.log(`Deep syncing: ${athlete.full_name}...`);
    const url = `https://labs-v2.competitor.com/api/seasonpoints?season=${YEAR}%20Overall&contact=${athlete.ironman_contact_id}`;
    
    try {
      const response = await fetch(url);
      const result = await response.json();
      const seasonPoints = result.resultsJson?.value || [];

      for (const season of seasonPoints) {
        const raceResults = season.wtc_seasonpoints_result || [];
        for (const res of raceResults) {
          // 1. Ensure Race exists
          const raceName = res['_wtc_eventid_value_formatted'] || `${YEAR} Unknown Race`;
          const eventId = res['_wtc_eventid_value'];
          
          let raceId;
          const { data: existingRace } = await supabase.from('races').select('id').eq('ironman_event_id', eventId).maybeSingle();
          
          if (existingRace) {
            raceId = existingRace.id;
          } else {
            let distanceType = '140.6';
            if (raceName.toLowerCase().includes('marathon') || raceName.toLowerCase().includes('runs')) {
              distanceType = 'other';
            } else if (raceName.includes('70.3')) {
              distanceType = '70.3';
            }

            const { data: newRace } = await supabase.from('races').insert({
              race_name: raceName,
              race_year: YEAR,
              brand: 'Ironman',
              ironman_event_id: eventId,
              distance_type: distanceType
            }).select().single();
            raceId = newRace?.id;
          }

          if (!raceId) continue;

          // 2. Upsert Result
          await supabase.from('results').upsert({
            athlete_id: athlete.id,
            race_id: raceId,
            source_rank_id: res.wtc_seasonpointid, // Using the unique ID from seasonpoints
            time_converted: res.wtc_finishtimeformatted,
            time_in_seconds: res.wtc_finishtime,
            points: res.wtc_points,
            age_group: res['_wtc_agegroupid_value_formatted'], // Added age_group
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
      // Delay để tránh bị chặn
      await delay(1500);
    } catch (err) {
      console.error(`Error deep syncing athlete ${athlete.full_name}:`, err);
    }
  }
}

async function run() {
  await syncAthletes();
  await syncDetailedResults();
  console.log('\n--- ALL DETAILED DATA SYNCED ---');
}

run();
