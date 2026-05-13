const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function runDiagnostics() {
  console.log('========================================');
  console.log('🔍 BestTriathlon Database Diagnostics');
  console.log('========================================\n');

  // 1. Total counts
  const { count: totalAthletes } = await supabase.from('athletes').select('*', { count: 'exact', head: true });
  const { count: totalRaces } = await supabase.from('races').select('*', { count: 'exact', head: true });
  const { count: totalResults } = await supabase.from('results').select('*', { count: 'exact', head: true });
  console.log('📊 TỔNG QUAN DATABASE:');
  console.log(`   Athletes: ${totalAthletes}`);
  console.log(`   Races: ${totalRaces}`);
  console.log(`   Results: ${totalResults}`);
  console.log('');

  // 2. Races by distance_type
  const { data: races } = await supabase.from('races').select('race_name, distance_type, race_year').order('race_year', { ascending: false });
  console.log('📋 DANH SÁCH RACES (theo distance_type):');
  const byDistance = {};
  races.forEach(r => {
    const dt = r.distance_type || 'NULL';
    if (!byDistance[dt]) byDistance[dt] = [];
    byDistance[dt].push(`${r.race_name} (${r.race_year})`);
  });
  for (const [type, raceList] of Object.entries(byDistance)) {
    console.log(`\n   [${type}] (${raceList.length} races):`);
    raceList.forEach(r => console.log(`      - ${r}`));
  }
  console.log('');

  // 3. Check "2026 IRONMAN Vietnam" specifically
  console.log('🔎 CHECK "IRONMAN Vietnam 2026":');
  const { data: vnRaces2026 } = await supabase.from('races')
    .select('id, race_name, race_year, distance_type')
    .ilike('race_name', '%vietnam%')
    .eq('race_year', 2026);
  if (vnRaces2026 && vnRaces2026.length > 0) {
    for (const r of vnRaces2026) {
      const { count } = await supabase.from('results').select('*', { count: 'exact', head: true }).eq('race_id', r.id);
      console.log(`   ✅ Race: "${r.race_name}" | distance: ${r.distance_type} | results: ${count}`);
    }
  } else {
    console.log('   ❌ KHÔNG TÌM THẤY race nào có tên chứa "Vietnam" năm 2026');
    // Search broader
    const { data: allRaces2026 } = await supabase.from('races')
      .select('id, race_name, race_year, distance_type')
      .eq('race_year', 2026);
    if (allRaces2026 && allRaces2026.length > 0) {
      console.log(`   Tất cả races năm 2026 (${allRaces2026.length}):`);
      for (const r of allRaces2026) {
        const { count } = await supabase.from('results').select('*', { count: 'exact', head: true }).eq('race_id', r.id);
        console.log(`      - "${r.race_name}" | distance: ${r.distance_type} | results: ${count}`);
      }
    }
  }
  console.log('');

  // 4. Results breakdown by distance_type and gender
  console.log('📊 RESULTS BREAKDOWN (distance_type x gender):');
  const { data: allResults } = await supabase.from('results')
    .select('athlete_id, race_id, time_in_seconds, gender_rank, age_group_rank, age_group')
    .gt('time_in_seconds', 0);
  
  // Get all races for mapping
  const raceMap = {};
  if (races) races.forEach(r => { /* we need id */ });
  // Better: get races with id
  const { data: racesWithId } = await supabase.from('races').select('id, race_name, distance_type, race_year');
  const raceById = {};
  if (racesWithId) racesWithId.forEach(r => raceById[r.id] = r);

  // Get athletes for gender info
  const { data: athletes } = await supabase.from('athletes').select('id, full_name, gender');
  const athleteById = {};
  if (athletes) athletes.forEach(a => athleteById[a.id] = a);

  // Count by distance x gender
  const breakdown = {};
  if (allResults) {
    allResults.forEach(r => {
      const race = raceById[r.race_id];
      const athlete = athleteById[r.athlete_id];
      const dist = race ? (race.distance_type || 'NULL') : 'UNKNOWN';
      const gender = athlete ? (athlete.gender || 'NULL') : 'UNKNOWN';
      const key = `${dist}_${gender}`;
      if (!breakdown[key]) breakdown[key] = 0;
      breakdown[key]++;
    });
  }
  
  console.log('   (chỉ tính results có time_in_seconds > 0)');
  for (const [key, count] of Object.entries(breakdown).sort()) {
    console.log(`   ${key}: ${count} results`);
  }
  console.log('');

  // 5. Check gender distribution in athletes
  console.log('👤 ATHLETES GENDER DISTRIBUTION:');
  const genderCount = {};
  if (athletes) {
    athletes.forEach(a => {
      const g = a.gender || 'NULL';
      if (!genderCount[g]) genderCount[g] = 0;
      genderCount[g]++;
    });
  }
  for (const [g, c] of Object.entries(genderCount).sort()) {
    console.log(`   ${g}: ${c}`);
  }
  console.log('');

  // 6. Check for 140.6 races specifically
  console.log('🏊 CHECK 140.6 (Full Distance) RACES:');
  const { data: fullRaces } = await supabase.from('races')
    .select('id, race_name, race_year, distance_type')
    .eq('distance_type', '140.6');
  if (fullRaces && fullRaces.length > 0) {
    for (const r of fullRaces) {
      const { count } = await supabase.from('results').select('*', { count: 'exact', head: true }).eq('race_id', r.id);
      const { count: countWithTime } = await supabase.from('results').select('*', { count: 'exact', head: true }).eq('race_id', r.id).gt('time_in_seconds', 0);
      console.log(`   "${r.race_name}" (${r.race_year}): ${count} total results, ${countWithTime} with time`);
    }
  } else {
    console.log('   ❌ KHÔNG TÌM THẤY race nào có distance_type = "140.6"');
  }
  console.log('');

  // 7. Check if sync is still running
  console.log('⏳ SYNC STATUS (last entry in SYNC_STATUS.md):');
  const fs = require('fs');
  try {
    const status = fs.readFileSync('/Users/hungdam/Documents/Antigavity/best-triathlon/SYNC_STATUS.md', 'utf-8');
    const lines = status.split('\n').filter(l => l.trim());
    const lastLines = lines.slice(-5);
    lastLines.forEach(l => console.log(`   ${l}`));
  } catch (e) {
    console.log('   Could not read SYNC_STATUS.md');
  }
  console.log('');

  // 8. Sample: check a known 140.6 race name pattern
  console.log('🔎 SEARCH: races chứa "IRONMAN" nhưng KHÔNG chứa "70.3":');
  const { data: fullIronman } = await supabase.from('races')
    .select('id, race_name, race_year, distance_type')
    .ilike('race_name', '%ironman%')
    .not('race_name', 'ilike', '%70.3%')
    .not('race_name', 'ilike', '%marathon%');
  if (fullIronman && fullIronman.length > 0) {
    fullIronman.forEach(r => {
      console.log(`   "${r.race_name}" (${r.race_year}) -> distance_type: ${r.distance_type || 'NULL'}`);
    });
  } else {
    console.log('   Không tìm thấy');
  }
  console.log('');

  console.log('========================================');
  console.log('🏁 DIAGNOSTICS COMPLETE');
  console.log('========================================');
}

runDiagnostics().catch(console.error);
