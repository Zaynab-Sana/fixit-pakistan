# FixIt Pakistan

A local service-provider marketplace built as a university project: vanilla JavaScript and Bootstrap frontend; Node.js, Express and MongoDB backend.

> **Demo only.** Providers are fictional. Payments, refunds, payouts and e-mail are simulated. No money moves.

## Quick start

Needs Node.js (26 LTS recommended) and a MongoDB Atlas connection string. Full instructions: [docs/SETUP-WINDOWS.md](docs/SETUP-WINDOWS.md).

```powershell
cd backend
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }   # then set MONGODB_URI and JWT_SECRET
npm run seed
npm start
```

Open http://localhost:5000.

| Role | E-mail | Password |
| --- | --- | --- |
| Admin | admin@fixit.demo | Admin@123 |
| Customer | customer@fixit.demo | Customer@123 |
| Provider | provider@fixit.demo | Provider@123 |

## Documentation

| File | Contents |
| --- | --- |
| [docs/SETUP-WINDOWS.md](docs/SETUP-WINDOWS.md) | Step-by-step setup, workflow walkthrough, common errors |
| [docs/API.md](docs/API.md) | All 76 endpoints with access, fields and example responses |
| [docs/TESTING.md](docs/TESTING.md) | Postman collection and automated tests |
| [backend/seed/README.md](backend/seed/README.md) | Demo data and importing old browser data |
| [docs/ORIGINAL-README.md](docs/ORIGINAL-README.md) | README of the original frontend-only version |

## Structure

```
frontend/   index.html, css/, assets/, js/ (api.js, app.js, dashboard.js, advanced.js)
backend/    config/ controllers/ middleware/ models/ routes/ services/ utils/ validators/ seed/ tests/
postman/    API collection
docs/       guides
```

A request passes through route, guards (session and role), validator, controller, service and model, with one error handler.

## Features

**Visitors:** categories, database search with filters, six sorts and paging, provider profiles, comparison of up to three with charts, price estimator, contact form, newsletter, Urdu navigation.

**Customers:** registration and sign-in, password change and reset, saved providers, booking, rescheduling and cancelling, simulated payment with failure and retry, receipts, refund requests, reviews with sub-scores, notifications, complaints, profile.

**Providers:** application and resubmission, profile, services, availability, booking requests and job status, cash collection, 14-day calendar, reviews and reporting, earnings and payout requests.

**Admins:** overview chart, users and suspension, provider approval, categories, bookings, payments, refunds, payouts, complaints, review moderation, contact messages, reports with CSV and print.

**Security:** bcrypt password hashes, JWT in an HttpOnly SameSite cookie, role and ownership checks on the server, input validation, operator-injection blocking, origin check, rate limits, security headers, CSV formula protection.

## Business rules

- Booking: Pending, Confirmed, In Progress, Completed. Cancellation only from Pending or Confirmed.
- One booking per provider per time slot, within the provider's days, hours and daily limit.
- The price is fixed when the booking is made.
- Cancelling a paid booking creates a refund request.
- Payouts cover completed, paid bookings with no refund pending; one open request at a time.
- Rating = sum of stars of published reviews / number of published reviews. Hidden reviews do not count.

## Known limitations

- Payments, refunds, payouts and e-mail are simulated. Password reset links appear in the server terminal, in development only.
- If an admin approves a refund while a job is still active, the booking stays open and cannot be paid again.
- A provider can accept a pending request after its date has passed; old requests do not expire.
- If an admin withdraws approval from a provider with active bookings, the provider cannot update them. The admin can cancel Pending or Confirmed ones, but not one In Progress.
- Rescheduling a confirmed booking keeps it confirmed. Rescheduling and some edits use browser prompt boxes.
- Admin and dashboard lists load at most 1,000 records. Keyword search is suited to demo-sized data.
- Rate limits are kept in memory, so they reset on restart and do not work across several servers.
- Not set up for public hosting. Production mode needs HTTPS, a real e-mail service and payment gateway, and no demo accounts.
- Urdu covers navigation only. No dark mode, photo or portfolio uploads, coupons, booking wizard or audit log.
- `assets/images/hero.jpg` is not included; the illustration shows instead.

## Testing

39 automated tests and the Postman collection passed on a local MongoDB server, and the three roles were exercised in Chromium. **Not tested:** MongoDB Atlas, Windows, Edge, Firefox and the Postman desktop app.
