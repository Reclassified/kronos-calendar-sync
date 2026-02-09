const puppeteer = require('puppeteer');
const config = require('./config');

async function scrapeSchedule() {
  const browser = await puppeteer.launch({
    headless: false,
    defaultViewport: { width: 1280, height: 900 },
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const page = await browser.newPage();
  let scheduleData = null;

  // Intercept all JSON responses to capture schedule data
  page.on('response', async (response) => {
    const contentType = response.headers()['content-type'] || '';
    if (!contentType.includes('application/json')) return;
    try {
      const json = await response.json();
      if (containsShiftData(json)) {
        scheduleData = json;
      }
    } catch {}
  });

  try {
    // Navigate to Kronos — will redirect to Microsoft SSO
    await page.goto(config.kronos.url, { waitUntil: 'networkidle2', timeout: 60000 });

    // Handle Microsoft SSO login
    await handleMicrosoftSSO(page);

    // Wait for Kronos to finish loading after SSO redirect
    await page.waitForFunction(
      () => window.location.hostname.includes('mykronos.com'),
      { timeout: 60000 }
    );

    // Navigate to schedule page if not already there
    if (!page.url().includes('myschedule')) {
      await page.goto(config.kronos.url, { waitUntil: 'networkidle2', timeout: 60000 });
    }

    // Wait for SPA to render and schedule data to load
    await new Promise((r) => setTimeout(r, 5000));

    // Click today's date to trigger schedule load if needed
    if (!scheduleData) {
      await triggerScheduleLoad(page);
      await new Promise((r) => setTimeout(r, 5000));
    }

    // Wait for the schedule API response
    await waitFor(() => scheduleData, 60000, 'Timed out waiting for schedule data.');

    const shifts = parseShifts(scheduleData);
    await browser.close();
    return shifts;
  } catch (error) {
    await browser.close();
    throw error;
  }
}

// Microsoft SSO: email → Next → password → Sign in → Stay signed in? → Yes
async function handleMicrosoftSSO(page) {
  // Step 1: Email
  const emailInput = await page.waitForSelector('input[name="loginfmt"], input[type="email"]', { timeout: 30000 });
  await emailInput.click({ clickCount: 3 });
  await emailInput.type(config.kronos.username, { delay: 20 });
  await page.click('input[type="submit"]');
  await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 2000));

  // Step 2: Password (may appear on same or different page)
  const passwordInput = await page.waitForSelector('input[name="passwd"], input[type="password"]', { timeout: 15000 });
  await passwordInput.click({ clickCount: 3 });
  await passwordInput.type(config.kronos.password, { delay: 20 });
  await page.click('input[type="submit"]');
  await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 2000));

  // Step 3: "Stay signed in?" — click Yes
  try {
    const staySignedIn = await page.waitForSelector('#idSIButton9, input[type="submit"]', { timeout: 10000 });
    if (staySignedIn) {
      await staySignedIn.click();
      await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }).catch(() => {});
    }
  } catch {
    // Prompt may not appear, that's fine
  }
}

async function triggerScheduleLoad(page) {
  const today = new Date().getDate().toString();
  await page.evaluate((todayStr) => {
    for (const el of document.querySelectorAll('td, div[role="gridcell"], button, a, span')) {
      if (el.textContent?.trim() === todayStr && el.offsetParent !== null) {
        el.click();
        return;
      }
    }
  }, today);
}

function containsShiftData(json) {
  if (!json) return false;
  const str = JSON.stringify(json);
  return (
    (str.includes('startDateTime') || str.includes('startDate') || str.includes('startDtm')) &&
    (str.includes('endDateTime') || str.includes('endDate') || str.includes('endDtm'))
  );
}

function waitFor(check, timeout, message) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const interval = setInterval(() => {
      if (check()) { clearInterval(interval); resolve(); }
      else if (Date.now() - start > timeout) { clearInterval(interval); reject(new Error(message)); }
    }, 1000);
  });
}

function parseShifts(data) {
  const shifts = [];
  const seen = new Set();

  function extract(obj) {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) { obj.forEach(extract); return; }

    const startKey = ['startDateTime', 'startDate', 'startDtm', 'startTime'].find((k) => k in obj);
    const endKey = ['endDateTime', 'endDate', 'endDtm', 'endTime'].find((k) => k in obj);

    if (startKey && endKey) {
      const start = new Date(obj[startKey]);
      const end = new Date(obj[endKey]);
      const key = `${start.getTime()}_${end.getTime()}`;
      if (!isNaN(start.getTime()) && !isNaN(end.getTime()) && !seen.has(key)) {
        seen.add(key);
        shifts.push({
          date: start.toISOString().split('T')[0],
          startTime: start.toISOString(),
          endTime: end.toISOString(),
        });
      }
    }

    for (const value of Object.values(obj)) {
      if (typeof value === 'object') extract(value);
    }
  }

  extract(data);
  return shifts;
}

module.exports = { scrapeSchedule };
