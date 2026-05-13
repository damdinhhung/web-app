const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });
const fs = require('fs');
const path = require('path');

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const YEARS = [2024, 2023];
const COUNTRY = 'Vietnam';
const LOG_FILE = 'sync-optimal.log';
const STATE_FILE = 'sync_state_optimal.json';

// Cầu chì: dừng sau 5 lỗi liên tiếp
let consecutiveErrors = 0;
const MAX_CONSECUTIVE_ERRORS = 5;

function log(msg) {
  const timestamp = new Date().toISOString();
  const formattedMsg = `[${timestamp}] ${msg}`;
  console.log(formattedMsg);
  fs.appendFileSync(LOG_FILE, formattedMsg + '\n');
}

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function loadState() {
  if (fs.existsSync(STATE_FILE)) {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  }
  return { processedContactIds: {} }; // { "2024": [...], "2023": [...] }
}

function saveState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

async function getRaceId(raceName, raceYear, ironmanEventId) {
  const { data: existingRace } = await supabase
    .from('races')
    .select('id')
    .eq('ironman_event_id', ironmanEventId)
    .maybeSingle();

  if (existingRace) return existingRace.id;

  // Classify distance
  let distanceType = 'other';
  const lowerName = raceName.toLowerCase();
  if (lowerName.includes('70.3')) distanceType = '70.3';
  else if (lowerName.includes('ironman') || lowerName.includes('140.6')) {
    if (!lowerName.includes('70.3')) distanceType = '140.6';
  }

  const { data: newRace } = await supabase
    .from('races')
    .insert({
      race_name: raceName,
      race_year: raceYear,
      distance_type: distanceType,
      brand: 'Ironman',
      ironman_event_id: ironmanEventId
    })
    .select()
    .single();

  return newRace?.id;
}

async function runOptimalSync() {
  const startTime = Date.now();
  let apiRequests = 0;
  let state = loadState();

  log(`=== KHỞI ĐỘNG PHƯƠNG ÁN TỐI ƯU CHO CÁC NĂM: ${YEARS.join(', ')} ===`);

  for (const year of YEARS) {
    if (!state.processedContactIds[year]) state.processedContactIds[year] = [];
    
    log(`\n>>> BẮT ĐẦU QUÉT NĂM ${year} <<<`);

    // BƯỚC 1: Lấy danh sách VĐV Việt Nam thực tế thi đấu
    log(`BƯỚC 1: Lấy danh sách VĐV tham gia năm ${year}...`);
    const athletesToSync = [];
    let currentPage = 1;
    const pageSize = 50;

    try {
      while (true) {
        const url = `https://labs-v2.competitor.com/api/ranks?seasonsname=${year}%20Overall&country=${COUNTRY}&agegroup=All&page=${currentPage}&pageSize=${pageSize}`;
        apiRequests++;
        
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);
        const response = await fetch(url, { signal: controller.signal });
        clearTimeout(timeoutId);
        
        const result = await response.json();
        const pageData = result.resultsJson?.data || [];
        const total = result.resultsJson?.totalCount || 0;
        
        athletesToSync.push(...pageData);
        log(`  [${year}] Đã lấy trang ${currentPage}: ${athletesToSync.length}/${total} VĐV`);

        if (athletesToSync.length >= total || pageData.length === 0) break;
        currentPage++;
        await delay(1000);
      }
    } catch (err) {
      log(`LỖI Ở BƯỚC 1 NĂM ${year}: ${err.message}`);
      continue;
    }

    log(`Tìm thấy tổng cộng ${athletesToSync.length} VĐV có thành tích năm ${year}.`);

    // BƯỚC 2: Quét chi tiết từng VĐV
    log(`BƯỚC 2: Quét chi tiết kết quả năm ${year}...`);
    let resultsInsertedForYear = 0;

    for (const athleteData of athletesToSync) {
      const contact = athleteData.Contact;
      if (!contact) continue;

      if (state.processedContactIds[year].includes(contact.ContactID)) {
        continue;
      }

      if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
        log(`CẦU CHÌ TỰ NGẮT: Dừng do có ${consecutiveErrors} lỗi liên tiếp.`);
        return; // Dừng toàn bộ tiến trình
      }

      try {
        log(`  [${year}] Đang quét: ${contact.FullName} (${contact.ContactID})...`);
        
        const { data: dbAthlete, error: upsertError } = await supabase.from('athletes').upsert({
          full_name: contact.FullName,
          gender: contact.Gender,
          country_code: 'VN',
          ironman_contact_id: contact.ContactID
        }, { onConflict: 'ironman_contact_id' }).select().single();

        if (upsertError) throw new Error(`Supabase Error: ${upsertError.message}`);
        if (!dbAthlete) throw new Error('Không thể lưu VĐV vào DB (Unknown)');

        const detailUrl = `https://labs-v2.competitor.com/api/seasonpoints?season=${year}%20Overall&contact=${contact.ContactID}`;
        apiRequests++;

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);
        const detailRes = await fetch(detailUrl, { signal: controller.signal });
        clearTimeout(timeoutId);

        const detailData = await detailRes.json();
        const seasons = detailData.resultsJson?.value || [];

        for (const season of seasons) {
          const raceResults = season.wtc_seasonpoints_result || [];
          for (const res of raceResults) {
            const raceName = res['_wtc_eventid_value_formatted'] || `${year} Unknown Race`;
            const eventId = res['_wtc_eventid_value'];
            
            const raceId = await getRaceId(raceName, year, eventId);
            if (!raceId) continue;

            const sourceId = res.wtc_seasonpointid || res.wtc_resultid;
            
            await supabase.from('results').upsert({
              athlete_id: dbAthlete.id,
              race_id: raceId,
              time_in_seconds: res.wtc_timeinseconds || 0,
              points: res.wtc_points || 0,
              source_rank_id: sourceId,
              rank_in_category: res.wtc_rankincategory || null,
              rank_overall: res.wtc_rankoverall || null,
              swim_time: res.wtc_swimtime || null,
              bike_time: res.wtc_biketime || null,
              run_time: res.wtc_runtime || null
            });
            resultsInsertedForYear++;
          }
        }

        state.processedContactIds[year].push(contact.ContactID);
        saveState(state);
        consecutiveErrors = 0;
        
        await delay(2500 + Math.random() * 1000); // Nghỉ 2.5-3.5s cho an toàn ban đêm
      } catch (err) {
        consecutiveErrors++;
        log(`  LỖI với ${contact.FullName} năm ${year}: ${err.message}`);
      }
    }
    log(`KẾT THÚC NĂM ${year}: Cập nhật ${resultsInsertedForYear} kết quả.`);
  }

  const duration = (Date.now() - startTime) / 1000;
  log(`\n=== HOÀN THÀNH TOÀN BỘ TIẾN TRÌNH QUÉT TỐI ƯU ===`);
  log(`- Tổng thời gian: ${duration} giây`);
  log(`- Tổng API Request: ${apiRequests}`);
}

runOptimalSync();
