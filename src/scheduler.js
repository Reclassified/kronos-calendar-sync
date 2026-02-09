const cron = require('node-cron');
const { scrapeSchedule } = require('./scraper');
const { authorize, addShifts } = require('./calendar');
const config = require('./config');

async function runSync() {
  const timestamp = new Date().toLocaleString();
  console.log(`\n[${timestamp}] Starting scheduled sync...`);

  try {
    const shifts = await scrapeSchedule();

    if (shifts.length === 0) {
      console.log('No shifts found.');
      return;
    }

    const auth = await authorize();
    const { added, skipped } = await addShifts(auth, shifts);
    console.log(`Sync complete. Added: ${added}, Skipped: ${skipped}`);
  } catch (err) {
    console.error('Sync failed:', err.message);
  }
}

console.log(`=== Kronos Calendar Sync Scheduler ===`);
console.log(`Schedule: ${config.cronSchedule}`);
console.log('Waiting for next scheduled run... (Press Ctrl+C to stop)\n');

// Validate cron expression
if (!cron.validate(config.cronSchedule)) {
  console.error(`Invalid cron expression: ${config.cronSchedule}`);
  process.exit(1);
}

cron.schedule(config.cronSchedule, runSync);

// Also run immediately on startup
runSync();
