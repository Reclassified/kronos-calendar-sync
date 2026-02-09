# Kronos Calendar Sync

Automatically sync your UKG Dimensions (MyKronos) work schedule to Google Calendar.

## How It Works

1. Opens a browser and logs into UKG Dimensions via Microsoft SSO
2. Intercepts the schedule API response to extract shift times
3. Creates Google Calendar events for each shift, skipping duplicates

## Setup

### Prerequisites

- [Node.js](https://nodejs.org/) 18+
- A Google Cloud project with the Calendar API enabled

### Install

```bash
git clone https://github.com/YOUR_USERNAME/kronos-calendar-sync.git
cd kronos-calendar-sync
npm install
```

### Configure

1. Copy `.env.example` to `.env` and fill in your Kronos credentials:

```
KRONOS_USERNAME=your_email@urbn.com
KRONOS_PASSWORD=your_password
```

2. Set up Google Calendar API:
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Create a project and enable the **Google Calendar API**
   - Create **OAuth 2.0 credentials** (Desktop app)
   - Download the JSON file and save it as `credentials/google.json`

3. On first run, a browser window will open for Google authorization. The refresh token is saved to `token.json` for future runs.

## Usage

### Manual sync

```bash
npm start
```

### Automated sync (runs on a cron schedule)

```bash
npm run schedule
```

The default schedule is daily at 6 AM. Change it in `.env`:

```
CRON_SCHEDULE=0 6 * * *
```

## Configuration

| Variable | Description | Default |
|---|---|---|
| `KRONOS_USERNAME` | UKG Dimensions login email | — |
| `KRONOS_PASSWORD` | UKG Dimensions password | — |
| `KRONOS_URL` | Schedule page URL | `https://urbn-ss1.prd.mykronos.com/wfd/ess/myschedule` |
| `GOOGLE_CALENDAR_ID` | Target calendar | `primary` |
| `CALENDAR_EVENT_TITLE` | Event title for shifts | `Work - URBN` |
| `CRON_SCHEDULE` | Cron expression for scheduler | `0 6 * * *` |

## Project Structure

```
├── src/
│   ├── index.js        # Manual sync entry point
│   ├── scraper.js      # Puppeteer + Microsoft SSO + API interception
│   ├── calendar.js     # Google Calendar OAuth2 + event creation
│   ├── scheduler.js    # Cron-based automated sync
│   └── config.js       # Environment config
├── credentials/        # Google OAuth credentials (gitignored)
├── .env                # Your credentials (gitignored)
└── package.json
```
