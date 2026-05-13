const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function mergeByName() {
  console.log("--- BẮT ĐẦU GỘP VĐV THEO TÊN (NAME-BASED MERGE) ---");

  // 1. Tải toàn bộ VĐV
  let allAthletes = [];
  let from = 0;
  const step = 1000;

  while (true) {
    const { data, error } = await supabase
      .from('athletes')
      .select('id, full_name, country_code, gender, ironman_contact_id')
      .range(from, from + step - 1);
    
    if (error) throw error;
    if (!data || data.length === 0) break;
    
    allAthletes.push(...data);
    from += step;
  }

  console.log(`- Đã tải ${allAthletes.length} VĐV.`);

  // 2. Gom nhóm theo Tên | Giới tính | Quốc gia
  const nameGroups = new Map();
  for (const a of allAthletes) {
    const key = `${a.full_name.toLowerCase().trim()}|${a.gender}|${a.country_code}`;
    if (!nameGroups.has(key)) nameGroups.set(key, []);
    nameGroups.get(key).push(a);
  }

  // 3. Thực hiện gộp
  let mergeCount = 0;
  for (const [key, members] of nameGroups) {
    if (members.length > 1) {
      // Tìm người "chuẩn" nhất để giữ lại
      // Ưu tiên: Có Ironman ID > Nhiều kết quả hơn (để đơn giản ở đây X sẽ lấy người có ID hoặc người đầu tiên)
      let main = members.find(m => m.ironman_contact_id !== null) || members[0];
      const duplicates = members.filter(m => m.id !== main.id);

      console.log(`\n> Gộp nhóm: ${main.full_name}`);
      console.log(`  Main: ID ${main.id}, IronmanID: ${main.ironman_contact_id}`);
      
      for (const dup of duplicates) {
        console.log(`  Duplicate: ID ${dup.id}, IronmanID: ${dup.ironman_contact_id} -> Gộp...`);
        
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
        const { error: delErr } = await supabase.from('athletes').delete().eq('id', dup.id);
        if (delErr) {
            console.error(`    ! Lỗi xóa: ${delErr.message}`);
        } else {
            mergeCount++;
        }
      }
    }
  }

  console.log(`\n--- HOÀN TẤT GỘP THEO TÊN ---`);
  console.log(`- Đã gộp thành công ${mergeCount} record trùng lặp.`);
}

mergeByName().catch(console.error);
