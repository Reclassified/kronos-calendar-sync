const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

module.exports = {
  kronos: {
    username: process.env.KRONOS_USERNAME,
    password: process.env.KRONOS_PASSWORD,
    url: process.env.KRONOS_URL || 'https://urbn-ss1.prd.mykronos.com/wfd/ess/myschedule',
  },
  google: {
    calendarId: process.env.GOOGLE_CALENDAR_ID || 'primary',
    credentialsPath: path.resolve(__dirname, '..', 'credentials', 'google.json'),
    tokenPath: path.resolve(__dirname, '..', 'token.json'),
  },
  eventTitle: process.env.CALENDAR_EVENT_TITLE || 'Work - URBN',
  cronSchedule: process.env.CRON_SCHEDULE || '0 6 * * *',
};
