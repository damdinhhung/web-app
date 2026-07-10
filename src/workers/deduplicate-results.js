const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function deduplicateResults() {
  console.log("--- BẮT ĐẦU DỌN DẸP TRÙNG LẶP KẾT QUẢ (RESULT DEDUPLICATION) ---");

  // 1. Lấy toàn bộ kết quả
  let allResults = [];
  let from = 0;
  const step = 1000;

  while (true) {
    const { data, error } = await supabase
      .from('results')
      .select('id, athlete_id, race_id, time_in_seconds')
      .range(from, from + step - 1);
    
    if (error) throw error;
    if (!data || data.length === 0) break;
    
    allResults.push(...data);
    from += step;
  }

  console.log(`- Đã tải ${allResults.length} kết quả thi đấu.`);

  // 2. Nhóm theo AthleteID + RaceID
  const groups = new Map();
  for (const r of allResults) {
    const key = `${r.athlete_id}|${r.race_id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }

  // 3. Xử lý trùng lặp
  let deleteCount = 0;
  for (const [key, results] of groups) {
    if (results.length > 1) {
      // Sắp xếp theo thời gian tốt nhất (tăng dần)
      results.sort((a, b) => (a.time_in_seconds || 999999) - (b.time_in_seconds || 999999));
      
      const best = results[0];
      const duplicates = results.slice(1);

      console.log(`\n> Phát hiện trùng lặp cho VĐV-Race: ${key}`);
      console.log(`  Giữ lại kết quả tốt nhất: ${best.id} (${best.time_in_seconds}s)`);
      
      for (const dup of duplicates) {
        console.log(`  Xóa kết quả thừa: ${dup.id} (${dup.time_in_seconds}s)`);
        const { error: delErr } = await supabase.from('results').delete().eq('id', dup.id);
        if (delErr) {
          console.error(`    ! Lỗi xóa: ${delErr.message}`);
        } else {
          deleteCount++;
        }
      }
    }
  }

  console.log(`\n--- HOÀN TẤT DỌN DẸP KẾT QUẢ ---`);
  console.log(`- Đã xóa ${deleteCount} kết quả trùng lặp.`);
}

deduplicateResults().catch(console.error);
