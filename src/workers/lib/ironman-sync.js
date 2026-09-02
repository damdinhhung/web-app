// Logic sync dùng chung cho cả sync-all-years.js (quét lịch sử thủ công)
// và weekly-sync.js (quét năm hiện tại, chạy tự động hàng tuần).

const COUNTRY = 'Vietnam';

function classifyDistance(raceName, res) {
  // Nếu API báo không có quãng đường bơi/đạp (chỉ chạy) thì đây không phải triathlon
  // (vd: City2Surf từng bị gán nhầm '140.6' vì tên không khớp từ khóa loại trừ nào bên dưới)
  if (res && !res.wtc_swimdistancecompleted && !res.wtc_bikedistancecompleted) return 'other';
  if (raceName.toLowerCase().includes('marathon') || raceName.toLowerCase().includes('runs') || raceName.includes('5150') || raceName.toLowerCase().includes('sprint')) return 'other';
  if (raceName.includes('70.3')) return '70.3';
  return '140.6';
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function syncAthletesForYear(supabase, log, year) {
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

async function syncDetailedResultsForYear(supabase, log, year) {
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
      log(`Error fetching athletes: ${error.message}`);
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
  return { processed, errors, resultsInserted };
}

module.exports = { COUNTRY, classifyDistance, delay, syncAthletesForYear, syncDetailedResultsForYear };
