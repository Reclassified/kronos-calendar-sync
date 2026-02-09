const fs = require('fs');
const http = require('http');
const { URL } = require('url');
const { google } = require('googleapis');
const config = require('./config');

const SCOPES = ['https://www.googleapis.com/auth/calendar.events'];

/**
 * Load OAuth2 client credentials and authorize.
 * On first run, opens a browser for user consent and saves the refresh token.
 */
async function authorize() {
  if (!fs.existsSync(config.google.credentialsPath)) {
    throw new Error(
      `Google credentials not found at ${config.google.credentialsPath}\n` +
      'Download OAuth2 credentials from Google Cloud Console and save as credentials/google.json'
    );
  }

  const content = JSON.parse(fs.readFileSync(config.google.credentialsPath, 'utf-8'));
  const { client_id, client_secret } = content.installed || content.web || {};

  if (!client_id || !client_secret) {
    throw new Error('Invalid Google credentials file. Expected "installed" or "web" OAuth2 credentials.');
  }

  const redirectUri = 'http://localhost:3000/oauth2callback';
  const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirectUri);

  // Check for existing token
  if (fs.existsSync(config.google.tokenPath)) {
    const token = JSON.parse(fs.readFileSync(config.google.tokenPath, 'utf-8'));
    oAuth2Client.setCredentials(token);

    // Refresh if expired
    oAuth2Client.on('tokens', (tokens) => {
      const current = JSON.parse(fs.readFileSync(config.google.tokenPath, 'utf-8'));
      const updated = { ...current, ...tokens };
      fs.writeFileSync(config.google.tokenPath, JSON.stringify(updated, null, 2));
    });

    return oAuth2Client;
  }

  // First-time authorization: start local server to receive the callback
  const code = await getAuthCodeViaLocalServer(oAuth2Client);
  const { tokens } = await oAuth2Client.getToken(code);
  oAuth2Client.setCredentials(tokens);
  fs.writeFileSync(config.google.tokenPath, JSON.stringify(tokens, null, 2));
  console.log('[Calendar] Token saved to', config.google.tokenPath);

  return oAuth2Client;
}

function getAuthCodeViaLocalServer(oAuth2Client) {
  return new Promise((resolve, reject) => {
    const authUrl = oAuth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: SCOPES,
      prompt: 'consent',
    });

    const server = http.createServer(async (req, res) => {
      try {
        const url = new URL(req.url, 'http://localhost:3000');
        if (url.pathname === '/oauth2callback') {
          const code = url.searchParams.get('code');
          if (!code) {
            res.end('No authorization code received.');
            return reject(new Error('No authorization code'));
          }
          res.end('Authorization successful! You can close this tab.');
          server.close();
          resolve(code);
        }
      } catch (err) {
        reject(err);
      }
    });

    server.listen(3000, () => {
      console.log('[Calendar] Authorize this app by visiting:');
      console.log(authUrl);

      // Try to open the URL in the default browser
      const { exec } = require('child_process');
      exec(`start "" "${authUrl}"`);
    });
  });
}

/**
 * Add shifts to Google Calendar, skipping duplicates.
 */
async function addShifts(auth, shifts) {
  const calendar = google.calendar({ version: 'v3', auth });
  let added = 0;
  let skipped = 0;

  for (const shift of shifts) {
    const isDuplicate = await checkDuplicate(calendar, shift);
    if (isDuplicate) {
      console.log(`[Calendar] Skipping duplicate: ${shift.date} ${shift.startTime}`);
      skipped++;
      continue;
    }

    await calendar.events.insert({
      calendarId: config.google.calendarId,
      resource: {
        summary: config.eventTitle,
        start: {
          dateTime: shift.startTime,
        },
        end: {
          dateTime: shift.endTime,
        },
        description: 'Synced from UKG Dimensions (MyKronos)',
      },
    });

    console.log(`[Calendar] Added: ${shift.date} ${new Date(shift.startTime).toLocaleTimeString()} - ${new Date(shift.endTime).toLocaleTimeString()}`);
    added++;
  }

  return { added, skipped };
}

/**
 * Check if a shift already exists in the calendar.
 */
async function checkDuplicate(calendar, shift) {
  const response = await calendar.events.list({
    calendarId: config.google.calendarId,
    timeMin: shift.startTime,
    timeMax: shift.endTime,
    q: config.eventTitle,
    singleEvents: true,
    maxResults: 5,
  });

  const events = response.data.items || [];
  return events.some((event) => {
    const existingStart = event.start.dateTime || event.start.date;
    const existingEnd = event.end.dateTime || event.end.date;
    return (
      new Date(existingStart).getTime() === new Date(shift.startTime).getTime() &&
      new Date(existingEnd).getTime() === new Date(shift.endTime).getTime() &&
      event.summary === config.eventTitle
    );
  });
}

module.exports = { authorize, addShifts };
