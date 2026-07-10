const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function fixGenders() {
  console.log("--- ĐANG BẮT ĐẦU KHÔI PHỤC GIỚI TÍNH TỪ AGE GROUP ---");

  // 1. Lấy danh sách VĐV thiếu giới tính chuẩn (không phải M hoặc F)
  const { data: athletes, error } = await supabase
    .from('athletes')
    .select('id, full_name, gender')
    .not('gender', 'in', '("M","F")');

  if (error) {
    console.error('Lỗi khi lấy danh sách VĐV:', error);
    return;
  }

  console.log(`- Tìm thấy ${athletes.length} VĐV cần kiểm tra giới tính.`);

  let updatedCount = 0;
  let skippedCount = 0;

  for (const athlete of athletes) {
    // 2. Lấy 1 kết quả bất kỳ của VĐV này
    const { data: results, error: resErr } = await supabase
      .from('results')
      .select('age_group')
      .eq('athlete_id', athlete.id)
      .limit(1);

    if (resErr || !results || results.length === 0) {
      skippedCount++;
      continue;
    }

    const ageGroup = results[0].age_group;
    if (ageGroup && (ageGroup.startsWith('M') || ageGroup.startsWith('F'))) {
      const detectedGender = ageGroup.charAt(0); // Lấy M hoặc F
      
      // 3. Cập nhật giới tính cho VĐV
      const { error: upErr } = await supabase
        .from('athletes')
        .update({ gender: detectedGender })
        .eq('id', athlete.id);

      if (upErr) {
        console.error(`  x Lỗi cập nhật cho ${athlete.full_name}:`, upErr.message);
      } else {
        console.log(`  ✓ ${athlete.full_name}: ${athlete.gender || 'null'} -> ${detectedGender} (từ ${ageGroup})`);
        updatedCount++;
      }
    } else {
      skippedCount++;
    }
  }

  console.log(`\n--- HOÀN TẤT ---`);
  console.log(`- Đã cập nhật thành công: ${updatedCount} VĐV.`);
  console.log(`- Bỏ qua (không có age_group): ${skippedCount} VĐV.`);
}

fixGenders();
