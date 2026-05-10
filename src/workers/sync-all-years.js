const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const COUNTRY = 'Vietnam';
// Quét toàn diện tất cả các năm
const YEARS = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016];

const LOG_FILE = path.join(__dirname, '../../..', 'SYNC_STATUS.md');

function log(msg) {
  const timestamp = new Date().toISOString();
  const line = `- [${timestamp}] ${msg}`;
  console.log(line);
  fs.appendFileSync(LOG_FILE, line + '\n');
}

function classifyDistance(raceName) {
  if (raceName.toLowerCase().includes('marathon') || raceName.toLowerCase().includes('runs') || raceName.includes('5150')) return 'other';
  if (raceName.includes('70.3')) return '70.3';
  return '140.6';
}

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function syncAthletesForYear(year) {
  log(`PASS 1: Fetching athlete list for ${year}...`);
  let currentPage = 1;
  const pageSize = 50;
  let totalCount = 0;
  let newAthletes = 0;

  do {
    const url = `https://labs-v2.competitor.com/api/ranks?seasonsname=${year}%20Overall&country=${COUNTRY}&agegroup=All&page=${currentPage}&pageSize=${pageSize}`;
    try {
      const response = await fetch(url);
      const result = await response.json();
      const athletesData = result.resultsJson?.data || [];
      totalCount = result.resultsJson?.totalCount || 0;

      for (const item of athletesData) {
        const { data } = await supabase.from('athletes').upsert({
          full_name: item.athlete,
          ironman_contact_id: item.ContactId,
          country_code: item.CountryISO2,
          gender: item.Gender
        }, { onConflict: 'ironman_contact_id' }).select();
        if (data && data.length > 0) newAthletes++;
      }
      currentPage++;
      await delay(500);
    } catch (err) {
      log(`ERROR fetching page ${currentPage} for ${year}: ${err.message}`);
      break;
    }
  } while ((currentPage - 1) * pageSize < totalCount);

  log(`PASS 1 DONE for ${year}: ${totalCount} athletes found, ${newAthletes} upserted.`);
  return totalCount;
}

async function syncDetailedResultsForYear(year) {
  log(`PASS 2: Deep Sync detailed results for ${year}...`);

  // Lấy danh sách VĐV có ContactId
  const { data: athletes } = await supabase
    .from('athletes')
    .select('id, full_name, ironman_contact_id')
    .not('ironman_contact_id', 'is', null);

  let processed = 0;
  let errors = 0;
  let resultsInserted = 0;

  for (const athlete of athletes) {
    const url = `https://labs-v2.competitor.com/api/seasonpoints?season=${year}%20Overall&contact=${athlete.ironman_contact_id}`;

    try {
      const response = await fetch(url);
      const result = await response.json();
      const seasonPoints = result.resultsJson?.value || [];

      for (const season of seasonPoints) {
        const raceResults = season.wtc_seasonpoints_result || [];
        for (const res of raceResults) {
          const raceName = res['_wtc_eventid_value_formatted'] || `${year} Unknown Race`;
          const eventId = res['_wtc_eventid_value'];
          if (!eventId) continue;

          // Ensure Race exists
          let raceId;
          const { data: existingRace } = await supabase.from('races').select('id').eq('ironman_event_id', eventId).maybeSingle();

          if (existingRace) {
            raceId = existingRace.id;
          } else {
            const distanceType = classifyDistance(raceName);
            const { data: newRace } = await supabase.from('races').insert({
              race_name: raceName,
              race_year: year,
              brand: 'Ironman',
              ironman_event_id: eventId,
              distance_type: distanceType
            }).select().single();
            raceId = newRace?.id;
          }
          if (!raceId) continue;

          // Upsert Result
          const sourceId = res.wtc_seasonpointid || res.wtc_resultid;
          if (!sourceId) continue;

          const { error: resError } = await supabase.from('results').upsert({
            athlete_id: athlete.id,
            race_id: raceId,
            source_rank_id: sourceId,
            time_converted: res.wtc_finishtimeformatted,
            time_in_seconds: res.wtc_finishtime,
            points: res.wtc_points,
            age_group: res['_wtc_agegroupid_value_formatted'],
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

          if (!resError) resultsInserted++;
        }
      }
      processed++;
      if (processed % 50 === 0) {
        log(`  ... ${year}: ${processed}/${athletes.length} athletes processed, ${resultsInserted} results so far.`);
      }
      // Throttle: nghỉ 1-2 giây ngẫu nhiên để tránh bị chặn
      await delay(1000 + Math.random() * 1000);
    } catch (err) {
      errors++;
      if (errors <= 5) {
        log(`  ERROR syncing ${athlete.full_name} for ${year}: ${err.message}`);
      }
    }
  }

  log(`PASS 2 DONE for ${year}: ${processed} athletes processed, ${resultsInserted} results inserted, ${errors} errors.`);
}

async function run() {
  // Initialize log file
  if (!fs.existsSync(LOG_FILE)) {
    fs.writeFileSync(LOG_FILE, `# Ironman Data Sync Status\n\nNăm 2025: ✅ DONE (đã chạy trước đó)\n\n`);
  }
  log('========================================');
  log('Starting multi-year sync...');

  for (const year of YEARS) {
    log(`\n>>> Starting sync for ${year} <<<`);
    const totalAthletes = await syncAthletesForYear(year);

    if (totalAthletes === 0) {
      log(`⚠️ No athletes found for ${year}. Skipping deep sync.`);
      fs.appendFileSync(LOG_FILE, `Năm ${year}: ⚠️ SKIP (0 athletes)\n`);
      continue;
    }

    await syncDetailedResultsForYear(year);

    // Cập nhật status file
    fs.appendFileSync(LOG_FILE, `Năm ${year}: ✅ DONE\n`);
    log(`✅ Year ${year} COMPLETED.`);

    // Nghỉ 5 giây giữa các năm
    log('Waiting 5 seconds before next year...');
    await delay(5000);
  }

  log('========================================');
  log('🎉 ALL YEARS SYNC COMPLETED!');
}

run().catch(err => {
  log(`FATAL ERROR: ${err.message}`);
  process.exit(1);
});
