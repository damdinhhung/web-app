const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function superMerge() {
  console.log("--- BẮT ĐẦU SIÊU GỘP (SUPER MERGE) VĐV ---");

  // 1. Lấy toàn bộ danh sách VĐV (vượt giới hạn 1000)
  let allAthletes = [];
  let from = 0;
  const step = 1000;

  while (true) {
    const { data, error } = await supabase
      .from('athletes')
      .select('id, full_name, ironman_contact_id')
      .range(from, from + step - 1);
    
    if (error) throw error;
    if (!data || data.length === 0) break;
    
    allAthletes.push(...data);
    from += step;
  }

  console.log(`- Đã tải ${allAthletes.length} VĐV.`);

  // 2. Gom nhóm theo ID (Case-Insensitive)
  const idGroups = new Map();
  for (const a of allAthletes) {
    if (!a.ironman_contact_id) continue;
    const key = a.ironman_contact_id.toUpperCase();
    if (!idGroups.has(key)) idGroups.set(key, []);
    idGroups.get(key).push(a);
  }

  // 3. Thực hiện gộp
  let mergeCount = 0;
  for (const [key, members] of idGroups) {
    if (members.length > 1) {
      // Chọn người đầu tiên làm Main (Ưu tiên người có ID chữ hoa nếu có)
      const main = members.find(m => m.ironman_contact_id === key) || members[0];
      const duplicates = members.filter(m => m.id !== main.id);

      console.log(`\n> Gộp nhóm ID: ${key}`);
      console.log(`  Main: ${main.full_name} (${main.id})`);
      
      for (const dup of duplicates) {
        console.log(`  Duplicate: ${dup.full_name} (${dup.id}) -> Gộp...`);
        
        // Di chuyển kết quả
        const { error: moveErr } = await supabase
          .from('results')
          .update({ athlete_id: main.id })
          .eq('athlete_id', dup.id);
        
        if (moveErr) {
          console.error(`    ! Lỗi di chuyển: ${moveErr.message}`);
          continue;
        }

        // Xóa record trùng
        await supabase.from('athletes').delete().eq('id', dup.id);
        mergeCount++;
      }
      
      // Đảm bảo Main có ID chữ hoa
      if (main.ironman_contact_id !== key) {
        await supabase.from('athletes').update({ ironman_contact_id: key }).eq('id', main.id);
      }
    } else {
      // Chỉ chuẩn hóa ID
      const main = members[0];
      if (main.ironman_contact_id !== key) {
        await supabase.from('athletes').update({ ironman_contact_id: key }).eq('id', main.id);
      }
    }
  }

  console.log(`\n--- HOÀN TẤT SIÊU GỘP ---`);
  console.log(`- Đã xử lý gộp ${mergeCount} VĐV trùng lặp.`);
}

superMerge().catch(console.error);
