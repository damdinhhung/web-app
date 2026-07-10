const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Utility to parse Ironman time string (HH:MM:SS) to seconds
function parseTimeToSeconds(timeStr) {
  if (!timeStr || timeStr === '00:00:00' || timeStr === '--') return 0;
  const parts = timeStr.split(':').map(Number);
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return 0;
}

async function fixZeroTimes() {
  const RACE_ID = '19396e88-b1c3-44da-b911-73c9ff637759'; // 2026 IRONMAN Vietnam
  console.log(`--- ĐANG LẤY DANH SÁCH 129 VĐV BỊ LỖI THỜI GIAN ---`);

  const { data: errorResults, error } = await supabase
    .from('results')
    .select(`
      id,
      athlete_id,
      athletes (
        ironman_contact_id,
        full_name
      )
    `)
    .eq('race_id', RACE_ID)
    .or('time_in_seconds.eq.0,time_in_seconds.is.null');

  if (error) {
    console.error('Lỗi khi lấy dữ liệu:', error);
    return;
  }

  console.log(`- Tìm thấy ${errorResults.length} kết quả cần sửa.`);

  for (const item of errorResults) {
    const contactId = item.athletes.ironman_contact_id;
    const athleteName = item.athletes.full_name;

    if (!contactId) {
      console.log(`! Bỏ qua ${athleteName} do không có Contact ID.`);
      continue;
    }

    try {
      console.log(`> Đang lấy lại dữ liệu cho: ${athleteName} (${contactId})...`);
      
      const response = await fetch(`https://labs-v2.competitor.com/api/seasonpoints/${contactId}`);
      const json = await response.json();
      const apiResults = json.resultsJson;

      if (!apiResults || apiResults.length === 0) {
        console.log(`  ? Không tìm thấy kết quả nào trên API cho ${athleteName}`);
        continue;
      }

      // Tìm kết quả của giải 2026 IRONMAN Vietnam trong đống kết quả trả về
      const targetResult = apiResults.find(r => r.RaceName.includes('2026 IRONMAN Vietnam'));

      if (targetResult) {
        const seconds = parseTimeToSeconds(targetResult.FinishTime);
        if (seconds > 0) {
          const { error: upErr } = await supabase
            .from('results')
            .update({
              time_in_seconds: seconds,
              time_converted: targetResult.FinishTime,
              swim_time: targetResult.SwimTime,
              bike_time: targetResult.BikeTime,
              run_time: targetResult.RunTime,
              t1_time: targetResult.T1Time,
              t2_time: targetResult.T2Time,
              status: 'FINISHER'
            })
            .eq('id', item.id);

          if (upErr) {
            console.error(`  x Lỗi cập nhật DB cho ${athleteName}:`, upErr.message);
          } else {
            console.log(`  ✓ Đã cập nhật thành công: ${targetResult.FinishTime}`);
          }
        } else {
          console.log(`  ! Kết quả trên API vẫn là 0 hoặc không hợp lệ cho ${athleteName}`);
        }
      } else {
        console.log(`  ! Không tìm thấy giải 2026 IRONMAN Vietnam trong lịch sử của ${athleteName}`);
      }

    } catch (err) {
      console.error(`  x Lỗi khi gọi API cho ${athleteName}:`, err.message);
    }

    // Nghỉ một chút để tránh spam API
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  console.log('--- HOÀN TẤT VIỆC SỬA LỖI THỜI GIAN ---');
}

fixZeroTimes();
