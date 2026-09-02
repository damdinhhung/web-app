const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: '.env.local' });
const { delay, syncAthletesForYear, syncDetailedResultsForYear } = require('./lib/ironman-sync');

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Quét toàn diện tất cả các năm từ 2024 lùi về 2013 (2025/2026 chạy riêng qua weekly-sync.js)
const YEARS = [2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015, 2014, 2013];

const LOG_FILE = path.join(__dirname, '../../..', 'SYNC_STATUS.md');

function log(msg) {
  const timestamp = new Date().toISOString();
  const line = `- [${timestamp}] ${msg}`;
  console.log(line);
  fs.appendFileSync(LOG_FILE, line + '\n');
}

async function run() {
  // Initialize log file
  if (!fs.existsSync(LOG_FILE)) {
    fs.writeFileSync(LOG_FILE, `# Ironman Data Sync Status\n\nNăm 2025: ✅ DONE (đã chạy trước đó)\n\n`);
  }
  log('========================================');
  log('Starting multi-year sync...');

  for (const year of YEARS) {
    log(`\n>>> Starting sync for ${year} <<<`);
    const totalAthletes = await syncAthletesForYear(supabase, log, year);

    if (totalAthletes === 0) {
      log(`⚠️ No NEW athletes found in Rank API for ${year}. Still proceeding with Deep Sync for existing DB athletes...`);
    }

    await syncDetailedResultsForYear(supabase, log, year);

    // Cập nhật status file
    fs.appendFileSync(LOG_FILE, `Năm ${year}: ✅ DONE\n`);
    log(`✅ Year ${year} COMPLETED.`);

    // Nghỉ 5 giây giữa các năm
    log('Waiting 5 seconds before next year...');
    await delay(5000);
  }

  log('========================================');
  log('🎉 ALL YEARS SYNC COMPLETED!');
}

run().catch(err => {
  log(`FATAL ERROR: ${err.message}`);
  process.exit(1);
});
