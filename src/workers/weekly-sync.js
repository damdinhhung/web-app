// Quét tự động hàng tuần cho năm hiện tại — chạy qua cron (xem SETUP_GUIDE.md).
// Sau khi quét xong: purge cache production + báo cáo qua Telegram (nếu đã cấu hình).

const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: '.env.local' });
const { syncAthletesForYear, syncDetailedResultsForYear } = require('./lib/ironman-sync');

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const YEAR = new Date().getFullYear();
const LOG_FILE = path.join(__dirname, '../../..', 'SYNC_STATUS.md');
const SITE_URL = 'https://besttriathlon.vn';

function log(msg) {
  const timestamp = new Date().toISOString();
  const line = `- [${timestamp}] ${msg}`;
  console.log(line);
  fs.appendFileSync(LOG_FILE, line + '\n');
}

async function getCounts() {
  const { count: athletes } = await supabase.from('athletes').select('*', { count: 'exact', head: true });
  const { count: results } = await supabase.from('results').select('*', { count: 'exact', head: true });
  return { athletes, results };
}

async function getNewRacesSince(sinceIso) {
  const { data: races } = await supabase.from('races')
    .select('id, race_name, distance_type, ironman_event_id')
    .eq('race_year', YEAR)
    .gte('created_at', sinceIso);
  if (!races || races.length === 0) return [];

  const enriched = [];
  for (const race of races) {
    const { count } = await supabase.from('results').select('*', { count: 'exact', head: true }).eq('race_id', race.id);
    if (!count || count === 0) continue; // race entity tồn tại nhưng không có kết quả VN thật (vd: bị xóa hết do lỗi dữ liệu)

    let eventDate = null;
    const { data: sample } = await supabase.from('results').select('athlete_id').eq('race_id', race.id).limit(1);
    if (sample?.[0]) {
      const { data: athlete } = await supabase.from('athletes').select('ironman_contact_id').eq('id', sample[0].athlete_id).maybeSingle();
      if (athlete?.ironman_contact_id) {
        try {
          const url = `https://labs-v2.competitor.com/api/seasonpoints?season=${YEAR}%20Overall&contact=${athlete.ironman_contact_id}`;
          const res = await fetch(url);
          const json = await res.json();
          for (const season of json.resultsJson?.value || []) {
            for (const r of season.wtc_seasonpoints_result || []) {
              if (r['_wtc_eventid_value'] === race.ironman_event_id) eventDate = r.wtc_eventdate;
            }
          }
        } catch { /* bỏ qua, không có ngày cũng không sao */ }
      }
    }
    enriched.push({ ...race, resultCount: count, eventDate });
  }
  return enriched.sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || ''));
}

async function purgeCache() {
  try {
    const res = await fetch(`${SITE_URL}/api/revalidate`);
    const json = await res.json();
    log(`Cache purge: ${JSON.stringify(json)}`);
  } catch (err) {
    log(`Cache purge FAILED: ${err.message}`);
  }
}

async function sendTelegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    log('Telegram chưa cấu hình (thiếu TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID) — bỏ qua bước báo cáo.');
    return;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' })
    });
    const json = await res.json();
    if (!json.ok) log(`Telegram send FAILED: ${JSON.stringify(json)}`);
    else log('Đã gửi báo cáo qua Telegram.');
  } catch (err) {
    log(`Telegram send FAILED: ${err.message}`);
  }
}

function fmtDate(iso) {
  if (!iso) return '?';
  const d = new Date(iso);
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

async function run() {
  if (!fs.existsSync(LOG_FILE)) fs.writeFileSync(LOG_FILE, `# Ironman Data Sync Status\n\n`);
  log('========================================');
  log(`Weekly sync started for year ${YEAR}`);

  const before = await getCounts();
  const startedAt = new Date().toISOString();

  await syncAthletesForYear(supabase, log, YEAR);
  const { errors } = await syncDetailedResultsForYear(supabase, log, YEAR);

  const after = await getCounts();
  const newRaces = await getNewRacesSince(startedAt);

  await purgeCache();

  const newAthletes = after.athletes - before.athletes;
  const newResults = after.results - before.results;

  let report = `🏊🚴🏃 <b>Best Triathlon — Quét tuần (${YEAR})</b>\n`;
  report += `VĐV mới: <b>${newAthletes}</b> | Kết quả mới: <b>${newResults}</b>\n`;
  if (newRaces.length > 0) {
    report += `\nGiải mới phát hiện:\n`;
    for (const r of newRaces) {
      report += `• ${fmtDate(r.eventDate)} — ${r.race_name} (${r.resultCount} VĐV)\n`;
    }
  } else {
    report += `\nKhông có giải mới nào trong đợt quét này.`;
  }
  if (errors > 0) report += `\n⚠️ ${errors} lỗi mạng khi quét (có thể còn thiếu dữ liệu vài VĐV).`;

  log(report.replace(/<\/?b>/g, ''));
  await sendTelegram(report);

  log('🎉 Weekly sync COMPLETED!');
}

run().catch(async (err) => {
  log(`FATAL ERROR: ${err.message}`);
  await sendTelegram(`⚠️ Best Triathlon weekly sync LỖI: ${err.message}`);
  process.exit(1);
});
