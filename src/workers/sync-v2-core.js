const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const AGE_GROUPS = [
  'M18-24', 'M25-29', 'M30-34', 'M35-39', 'M40-44', 'M45-49', 'M50-54', 'M55-59', 'M60-64', 'M65-69', 'M70-74', 'M75-79', 'M80-84',
  'F18-24', 'F25-29', 'F30-34', 'F35-39', 'F40-44', 'F45-49', 'F50-54', 'F55-59', 'F60-64', 'F65-69', 'F70-74', 'F75-79', 'F80-84'
];

const TARGET_GROUP = process.argv[3]; // Tham số lọc nhóm tuổi nếu có

async function syncYearV2(year) {
  console.log(`\n=== BẮT ĐẦU QUÉT TOÀN DIỆN NĂM ${year} (V2 - AGE GROUP BASED) ===`);
  
  const groupsToSync = TARGET_GROUP ? AGE_GROUPS.filter(g => g === TARGET_GROUP) : AGE_GROUPS;

  for (const group of groupsToSync) {
    console.log(`\n--- Đang quét Nhóm tuổi: ${group} ---`);
    let page = 1;
    let totalInGroup = 0;

    while (true) {
      const url = `https://labs-v2.competitor.com/api/ranks?seasonsname=${year}%20Overall&country=Vietnam&agegroup=${group}&page=${page}&pageSize=10`;
      const res = await fetch(url);
      const data = await res.json();
      const athletes = data.resultsJson.data || [];
      const totalCount = data.resultsJson.totalCount || 0;

      if (athletes.length === 0) break;

      for (const athleteData of athletes) {
        const contactId = athleteData.Contact.ContactID.toUpperCase();
        const fullName = athleteData.Contact.FullName;
        
        process.stdout.write(`  > Syncing: ${fullName} (${contactId})... `);
        
        try {
          await syncAthleteDetailed(contactId, year, fullName);
          console.log("OK");
        } catch (err) {
          console.log(`LỖI: ${err.message}`);
        }
      }

      totalInGroup += athletes.length;
      if (totalInGroup >= totalCount || athletes.length < 10) break;
      page++;
    }
    console.log(`Hoàn tất nhóm ${group}: ${totalInGroup} VĐV.`);
  }
}

async function syncAthleteDetailed(contactId, year, fullName) {
  const url = `https://labs-v2.competitor.com/api/seasonpoints?season=${year}%20Overall&contact=${contactId}`;
  const response = await fetch(url);
  const result = await response.json();
  const seasonPoints = result.resultsJson?.value || [];

  if (seasonPoints.length === 0) return;

  // 1. Upsert Athlete (Luôn chuẩn hóa ID và thông tin)
  const { data: athlete, error: aErr } = await supabase.from('athletes').upsert({
    full_name: fullName,
    ironman_contact_id: contactId,
    country_code: 'VN',
    gender: contactId.startsWith('M') ? 'M' : (contactId.startsWith('F') ? 'F' : null) // Dự đoán giới tính nếu có thể
  }, { onConflict: 'ironman_contact_id' }).select().single();

  if (aErr) throw new Error(`Athlete Upsert Error: ${aErr.message}`);

  // 2. Duyệt qua các kết quả trong mùa giải
  for (const season of seasonPoints) {
    const raceResults = season.wtc_seasonpoints_result || [];
    for (const res of raceResults) {
      // Upsert Race
      const { data: race, error: rErr } = await supabase.from('races').upsert({
        race_name: res['_wtc_eventid_value_formatted'],
        race_year: year,
        brand: 'Ironman',
        ironman_event_id: res['_wtc_eventid_value']
      }, { onConflict: 'ironman_event_id' }).select().single();

      if (rErr) throw new Error(`Race Upsert Error: ${rErr.message}`);

      // Upsert Result (Sử dụng đúng tên cột đã audit)
      const { error: resErr } = await supabase.from('results').upsert({
        athlete_id: athlete.id,
        race_id: race.id,
        source_rank_id: res.wtc_seasonpointid || res.wtc_resultid,
        time_converted: res.wtc_finishtimeformatted,
        time_in_seconds: res.wtc_finishtime || 0,
        points: res.wtc_points || 0,
        age_group: res['_wtc_agegroupid_value_formatted'],
        age_group_rank: res.wtc_finishrankgroup,
        gender_rank: res.wtc_finishrankgender,
        overall_rank: res.wtc_finishrankoverall,
        status: res.wtc_dnf ? 'DNF' : (res.wtc_dns ? 'DNS' : (res.wtc_dq ? 'DQ' : 'FINISHER')),
        swim_time: res.wtc_swimtimeformatted,
        bike_time: res.wtc_biketimeformatted,
        run_time: res.wtc_runtimeformatted,
        t1_time: res.wtc_transition1timeformatted,
        t2_time: res.wtc_transitiontime2formatted,
        swim_rank: res.wtc_swimrankgroup,
        bike_rank: res.wtc_bikerankgroup,
        run_rank: res.wtc_runrankgroup
      }, { onConflict: 'source_rank_id' });

      if (resErr) throw new Error(`Result Upsert Error: ${resErr.message}`);
    }
  }
}

// Chạy thử nghiệm cho năm 2024
const targetYear = process.argv[2] || 2024;
syncYearV2(targetYear).catch(console.error);
