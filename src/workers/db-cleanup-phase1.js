const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function cleanupPhase1() {
  console.log("--- BẮT ĐẦU GIAI ĐOẠN 1: CHUẨN HÓA & DỌN DẸP DATABASE ---");

  // 1. Chuẩn hóa ID về UPPERCASE
  console.log("1. Đang chuẩn hóa ironman_contact_id về UPPERCASE...");
  const { data: allWithIds, error: fetchErr } = await supabase
    .from('athletes')
    .select('id, ironman_contact_id')
    .not('ironman_contact_id', 'is', null);

  if (fetchErr) throw fetchErr;

  let updateCount = 0;
  for (const a of allWithIds) {
    const upperId = a.ironman_contact_id.toUpperCase();
    if (a.ironman_contact_id !== upperId) {
      await supabase.from('athletes').update({ ironman_contact_id: upperId }).eq('id', a.id);
      updateCount++;
    }
  }
  console.log(`   - Đã cập nhật ${updateCount} records về chữ hoa.`);

  // 2. Tìm và gộp VĐV trùng ID
  console.log("2. Đang tìm kiếm các VĐV trùng ID để gộp...");
  const { data: athletes } = await supabase
    .from('athletes')
    .select('id, full_name, ironman_contact_id')
    .not('ironman_contact_id', 'is', null);

  const idMap = new Map();
  const toMerge = [];

  for (const a of athletes) {
    if (idMap.has(a.ironman_contact_id)) {
      toMerge.push({ main: idMap.get(a.ironman_contact_id), duplicate: a });
    } else {
      idMap.set(a.ironman_contact_id, a);
    }
  }

  console.log(`   - Tìm thấy ${toMerge.length} trường hợp trùng lặp.`);

  for (const pair of toMerge) {
    console.log(`   - Đang gộp: ${pair.main.full_name} (${pair.main.id}) <- ${pair.duplicate.full_name} (${pair.duplicate.id})`);
    
    // Di chuyển kết quả
    const { error: moveErr } = await supabase
      .from('results')
      .update({ athlete_id: pair.main.id })
      .eq('athlete_id', pair.duplicate.id);
    
    if (moveErr) {
      console.error(`     ! Lỗi khi di chuyển kết quả: ${moveErr.message}`);
      continue;
    }

    // Xóa record trùng
    await supabase.from('athletes').delete().eq('id', pair.duplicate.id);
    console.log(`     + Hoàn tất gộp.`);
  }

  // 3. Xử lý trường hợp trùng tên (1 có ID, 1 không có ID)
  console.log("3. Đang xử lý trường hợp trùng tên (1 có ID, 1 không)...");
  const { data: allAthletes } = await supabase.from('athletes').select('*');
  const nameMap = new Map();

  for (const a of allAthletes) {
    const nameKey = a.full_name.toLowerCase().trim();
    if (nameMap.has(nameKey)) {
      const existing = nameMap.get(nameKey);
      // Nếu 1 người có ID, 1 người không -> Gộp vào người có ID
      if (a.ironman_contact_id && !existing.ironman_contact_id) {
        await mergeByName(a, existing);
        nameMap.set(nameKey, a); // Giữ người có ID
      } else if (!a.ironman_contact_id && existing.ironman_contact_id) {
        await mergeByName(existing, a);
      }
    } else {
      nameMap.set(nameKey, a);
    }
  }

  console.log("--- HOÀN TẤT GIAI ĐOẠN 1 ---");
}

async function mergeByName(main, duplicate) {
  console.log(`   - Gộp theo tên: ${main.full_name} (Có ID: ${main.ironman_contact_id}) <- (Không ID)`);
  await supabase.from('results').update({ athlete_id: main.id }).eq('athlete_id', duplicate.id);
  await supabase.from('athletes').delete().eq('id', duplicate.id);
}

cleanupPhase1().catch(console.error);
