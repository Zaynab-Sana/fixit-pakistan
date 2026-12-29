# Demo data

All records created here are marked `isDemo: true`. Every account and provider is fictional.

| Role | Email | Password |
| --- | --- | --- |
| Admin | admin@fixit.demo | Admin@123 |
| Customer | customer@fixit.demo | Customer@123 |
| Provider (Muhammad Ali) | provider@fixit.demo | Provider@123 |

These passwords are public. Never use this data on a real, public website.

| Command (run in `backend`) | What it does |
| --- | --- |
| `npm run seed` | Adds the demo data that is missing. Existing records are not changed, except that the first run completes the starter profile made by `seed:base`. |
| `npm run seed -- --reset --yes` | **Erases every record** in the database named in `.env`, then loads the demo data. |
| `npm run seed:base` | Only the categories and three demo accounts. |
| `npm run import:legacy -- "path\to\fixit2-export.json"` | Imports data from the old browser-only version. |

Import once, before you edit anything in the new version. Running it again creates no duplicates but applies the old profile, service and availability settings again.

To create the export file, follow the comments at the top of `export-from-browser.js`.
