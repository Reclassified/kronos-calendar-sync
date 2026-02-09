const { scrapeSchedule } = require('./scraper');
const { authorize, addShifts } = require('./calendar');

async function main() {
  console.log('=== Kronos → Google Calendar Sync ===\n');

  // Step 1: Scrape schedule from Kronos
  console.log('[1/3] Scraping schedule from UKG Dimensions...');
  const shifts = await scrapeSchedule();

  if (shifts.length === 0) {
    console.log('\nNo shifts found. Nothing to sync.');
    return;
  }

  console.log(`\nFound ${shifts.length} shift(s):`);
  shifts.forEach((s) => {
    const start = new Date(s.startTime).toLocaleString();
    const end = new Date(s.endTime).toLocaleTimeString();
    console.log(`  ${s.date}: ${start} - ${end}`);
  });

  // Step 2: Authorize with Google Calendar
  console.log('\n[2/3] Connecting to Google Calendar...');
  const auth = await authorize();

  // Step 3: Sync shifts
  console.log('\n[3/3] Syncing shifts to Google Calendar...');
  const { added, skipped } = await addShifts(auth, shifts);

  console.log(`\nDone! Added: ${added}, Skipped (duplicates): ${skipped}`);
}

main().catch((err) => {
  console.error('\nFatal error:', err.message);
  process.exit(1);
});
