const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

function parseTimeToSeconds(timeStr) {
  if (!timeStr || timeStr === '00:00:00' || timeStr === '--') return 0;
  const parts = timeStr.split(':').map(Number);
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return 0;
}

async function syncMissing2026() {
  console.log("--- ĐANG QUÉT THÀNH TÍCH 2026 CHO VĐV THIẾU DỮ LIỆU ---");

  // 1. Lấy danh sách VĐV có ID nhưng chưa có dòng nào trong bảng results
  const { data: allAthletes } = await supabase
    .from('athletes')
    .select('id, full_name, ironman_contact_id')
    .not('ironman_contact_id', 'is', null);

  const { data: results } = await supabase.from('results').select('athlete_id');
  const hasResults = new Set(results.map(r => r.athlete_id));
  
  const targetAthletes = allAthletes.filter(a => !hasResults.has(a.id));

  console.log(`- Tìm thấy ${targetAthletes.length} VĐV cần quét.`);

  for (let i = 0; i < targetAthletes.length; i++) {
    const athlete = targetAthletes[i];
    console.log(`[${i+1}/${targetAthletes.length}] Đang quét 2026: ${athlete.full_name} (${athlete.ironman_contact_id})...`);

    try {
      const response = await fetch(`https://labs-v2.competitor.com/api/seasonpoints/${athlete.ironman_contact_id}`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept': 'application/json, text/plain, */*',
          'Referer': 'https://www.ironman.com/',
          'Origin': 'https://www.ironman.com'
        }
      });

      if (!response.ok) {
        console.log(`  ! Lỗi HTTP: ${response.status}`);
        if (response.status === 403 || response.status === 429) {
          console.log("  !!! Bị chặn. Nghỉ 60 giây...");
          await new Promise(resolve => setTimeout(resolve, 60000));
          i--; continue;
        }
        continue;
      }

      const json = await response.json();
      const apiResults = json.resultsJson || [];

      // CHỈ LẤY CÁC GIẢI TRONG NĂM 2026
      const results2026 = apiResults.filter(r => r.RaceYear == "2026");

      if (results2026.length > 0) {
        console.log(`  ✓ Tìm thấy ${results2026.length} giải trong năm 2026.`);
        
        for (const res of results2026) {
          // Tìm hoặc tạo Race
          let raceId;
          const { data: raceData } = await supabase
            .from('races')
            .select('id')
            .eq('race_name', res.RaceName)
            .single();

          if (raceData) {
            raceId = raceData.id;
          } else {
            const { data: newRace } = await supabase
              .from('races')
              .insert({
                race_name: res.RaceName,
                race_year: 2026,
                distance_type: res.RaceName.includes('70.3') ? '70.3' : '140.6'
              })
              .select()
              .single();
            raceId = newRace?.id;
          }

          if (raceId) {
            const { error: upsertErr } = await supabase.from('results').upsert({
              athlete_id: athlete.id,
              race_id: raceId,
              time_in_seconds: parseTimeToSeconds(res.FinishTime),
              time_converted: res.FinishTime,
              swim_time: res.SwimTime,
              bike_time: res.BikeTime,
              run_time: res.RunTime,
              status: 'FINISHER',
              source_rank_id: res.RankId
            });
            if (upsertErr) console.error("  x Lỗi lưu DB:", upsertErr.message);
          }
        }
      } else {
        console.log(`  - Không có giải nào trong năm 2026.`);
      }
    } catch (err) {
      console.error(`  ! Lỗi: ${err.message}`);
    }

    // Nghỉ ngẫu nhiên 1-2 giây
    await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 1000));
  }

  console.log("--- HOÀN TẤT QUÉT 2026 ---");
}

syncMissing2026();
