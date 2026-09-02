const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const COUNTRY = 'Vietnam';
// Quét toàn diện tất cả các năm từ 2026 lùi về 2013
// Tiếp tục quét các năm còn lại sau khi đã xong 2026 và 2025
const YEARS = [2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015, 2014, 2013];

const LOG_FILE = path.join(__dirname, '../../..', 'SYNC_STATUS.md');

function log(msg) {
  const timestamp = new Date().toISOString();
  const line = `- [${timestamp}] ${msg}`;
  console.log(line);
  fs.appendFileSync(LOG_FILE, line + '\n');
}

function classifyDistance(raceName, res) {
  // Nếu API báo không có quãng đường bơi/đạp (chỉ chạy) thì đây không phải triathlon
  // (vd: City2Surf từng bị gán nhầm '140.6' vì tên không khớp từ khóa loại trừ nào bên dưới)
  if (res && !res.wtc_swimdistancecompleted && !res.wtc_bikedistancecompleted) return 'other';
  if (raceName.toLowerCase().includes('marathon') || raceName.toLowerCase().includes('runs') || raceName.includes('5150') || raceName.toLowerCase().includes('sprint')) return 'other';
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
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000);
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);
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

  // Lấy danh sách VĐV có ContactId (vượt qua giới hạn 1000 row của Supabase bằng phân trang)
  let allAthletes = [];
  let from = 0;
  let to = 999;
  let hasMore = true;
  
  while (hasMore) {
    const { data: athletesChunk, error } = await supabase
      .from('athletes')
      .select('id, full_name, ironman_contact_id')
      .not('ironman_contact_id', 'is', null)
      .range(from, to);
      
    if (error) {
      console.error('Error fetching athletes:', error);
      break;
    }
    
    if (athletesChunk && athletesChunk.length > 0) {
      allAthletes = allAthletes.concat(athletesChunk);
      from += 1000;
      to += 1000;
    } else {
      hasMore = false;
    }
  }

  log(`PASS 2: Deep Sync detailed results for ${year}... (Total athletes to check: ${allAthletes.length})`);

  let processed = 0;
  let errors = 0;
  let resultsInserted = 0;

  for (const athlete of allAthletes) {
    const url = `https://labs-v2.competitor.com/api/seasonpoints?season=${year}%20Overall&contact=${athlete.ironman_contact_id}`;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000);
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);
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
            const distanceType = classifyDistance(raceName, res);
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

          // Xóa kết quả cũ nếu có (bản ghi từ file JSON cũ ko có source_rank_id)
          await supabase.from('results').delete()
            .eq('athlete_id', athlete.id)
            .eq('race_id', raceId)
            .is('source_rank_id', null);

          const { error: resError } = await supabase.from('results').upsert({
            athlete_id: athlete.id,
            race_id: raceId,
            source_rank_id: sourceId,
            time_converted: res.wtc_finishtimeformatted,
            time_in_seconds: res.wtc_finishtime,
            status: res.wtc_dnf ? 'DNF' : (res.wtc_dns ? 'DNS' : (res.wtc_dq ? 'DQ' : 'FINISHER')),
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
      if (processed % 10 === 0) {
        log(`  ... ${year}: ${processed}/${allAthletes.length} athletes processed, ${resultsInserted} results so far.`);
      }
      // Throttle: nghỉ 2-3 giây ngẫu nhiên để tránh bị chặn hoàn toàn khi quét diện rộng
      await delay(2000 + Math.random() * 2000);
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
      log(`⚠️ No NEW athletes found in Rank API for ${year}. Still proceeding with Deep Sync for existing DB athletes...`);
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
