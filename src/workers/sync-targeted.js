const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const COUNTRY = 'Vietnam';

/**
 * Script này cho phép quét dữ liệu theo từng Giải đấu cụ thể.
 * Hưng có thể thêm tên giải và năm vào mảng TARGET_RACES bên dưới.
 */
const TARGET_RACES = [
  { name: 'IRONMAN Boulder', year: 2014 },
  { name: 'IRONMAN California', year: 2025 },
  { name: 'VNG IRONMAN 70.3 Vietnam', year: 2026 }
];

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function getRaceId(raceName, raceYear, ironmanEventId) {
  const { data: existingRace } = await supabase
    .from('races')
    .select('id')
    .eq('race_name', raceName)
    .eq('race_year', raceYear)
    .maybeSingle();

  if (existingRace) return existingRace.id;

  // Classify distance
  let distanceType = 'other';
  const lowerName = raceName.toLowerCase();
  if (lowerName.includes('70.3') || lowerName.includes('half')) distanceType = '70.3';
  else if (lowerName.includes('140.6') || lowerName.includes('full') || lowerName.includes('ironman')) {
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

async function syncTargetedRaces() {
  console.log(`Starting Targeted Sync for ${TARGET_RACES.length} races...`);

  for (const target of TARGET_RACES) {
    console.log(`>>> Processing: ${target.name} (${target.year}) <<<`);
    
    // 1. Tìm VĐV Việt Nam trong giải này
    const url = `https://labs-v2.competitor.com/api/ranks?eventname=${encodeURIComponent(target.name)}&seasonsname=${target.year}%20Overall&country=${COUNTRY}&agegroup=All&page=1&pageSize=100`;
    
    try {
      const response = await fetch(url);
      const data = await response.json();
      const athletes = data.resultsJson?.data || [];
      
      console.log(`Found ${athletes.length} athletes in this race.`);

      for (const athleteData of athletes) {
        const contact = athleteData.Contact;
        if (!contact) continue;

        // 2. Upsert Athlete
        const { data: athlete } = await supabase
          .from('athletes')
          .upsert({
            full_name: contact.FullName,
            gender: contact.Gender,
            country_code: 'VN',
            ironman_contact_id: contact.ContactID
          })
          .select()
          .single();

        if (!athlete) continue;

        // 3. Quét kết quả chi tiết của VĐV này (Deep Sync)
        const detailUrl = `https://labs-v2.competitor.com/api/seasonpoints?season=${target.year}%20Overall&contact=${athlete.ironman_contact_id}`;
        const detailRes = await fetch(detailUrl);
        const detailData = await detailRes.json();
        const seasons = detailData.resultsJson?.value || [];

        for (const season of seasons) {
          const raceResults = season.wtc_seasonpoints_result || [];
          for (const res of raceResults) {
            const raceName = res['_wtc_eventid_value_formatted'] || `${target.year} Unknown Race`;
            const eventId = res['_wtc_eventid_value'];
            
            const raceId = await getRaceId(raceName, target.year, eventId);
            if (!raceId) continue;

            const sourceId = res.wtc_seasonpointid || res.wtc_resultid;
            
            // Xóa rác cũ
            await supabase.from('results').delete()
              .eq('athlete_id', athlete.id)
              .eq('race_id', raceId)
              .is('source_rank_id', null);

            // Upsert kết quả chuẩn
            await supabase.from('results').upsert({
              athlete_id: athlete.id,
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
          }
        }
        
        console.log(`  Synced results for ${contact.FullName}`);
        await delay(2000); // Throttle an toàn
      }
    } catch (err) {
      console.error(`Error processing ${target.name}:`, err.message);
    }
  }

  console.log("Targeted Sync Completed!");
}

syncTargetedRaces();
