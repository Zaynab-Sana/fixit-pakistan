# FixIt Pakistan (university demo)
Static frontend: HTML5, CSS3, vanilla JS, Bootstrap 5, Bootstrap Icons, Chart.js (CDN, so internet is needed).

## Run
Open `index.html`, or: `python -m http.server 8000` in this folder, then http://localhost:8000

## Demo accounts (fictional)
- Customer: customer@fixit.demo / Customer@123
- Provider: provider@fixit.demo / Provider@123 (Muhammad Ali, AC & HVAC, Lahore)
- Admin: admin@fixit.demo / Admin@123

## Demo workflow
1. Search "electrician"/"AC" on the homepage, then Book now (signs you in as customer).
2. Sign out, sign in as Provider: Accept, Start job, Mark completed.
3. Sign in as Customer: Pay now (tick "simulate failure" first to see Retry), Receipt, Review, Request refund.
4. Sign in as Admin: approve Rana Solar, approve/reject the refund, hide the review, export bookings CSV.
5. Sign up as a Provider to create a Pending application for the admin.

## Pages (hash routes in index.html)
#home #services #find #how #about #contact #faq #help #privacy #terms #sign-in #sign-up #provider-register #forgot #provider/ID #dash

## Dashboards
Each role has a sidebar (offcanvas on mobile). Customer: bookings tabs, saved, payments, reviews, notifications, complaints, profile. Provider: requests, calendar, services CRUD, availability (drives bookable slots), earnings and payout requests, reviews, profile. Admin: users, provider verification, categories, bookings, payments and refunds, payouts, complaints, review moderation, reports with CSV and print.

## Photos
Drop a landscape photo named `assets/images/hero.jpg` and it is used automatically as the hero background (otherwise the bundled illustration shows).

## Limitations
No backend: data lives in this browser's LocalStorage (key `fixit2`) and does not sync across devices. Sign-in is a demo (passwords are hashed with a weak demo hash, not production security). Payments, refunds, emails are simulated.
Not built yet: separate .html files per page, dark mode, full Urdu translation (navigation only), portfolio uploads, real photographs, reschedule modal (uses a prompt).

## Advanced search, ratings and comparison (js/advanced.js)
- **In-memory indexes** (JS Map/Set, not database indexes) by category, city, neighbourhood, approval and availability. They rebuild automatically when provider data changes. `FixSearch.search(filters)` is the single search function.
- Find Professionals: keyword autocomplete, neighbourhood / min rating / max price / experience / available-now filters, six sort options, removable filter chips, Clear, live result count, Load more, empty state with nearby cities and categories, URL query params (`?q=&cat=&city=&hood=`), demo panel.
- **Compare up to 3 professionals**: radar chart (workmanship, punctuality, communication, value), price bar chart, experience bar chart and a table. Missing data shows "No data".
- **Rating rule**: average = sum of overall stars of published reviews / count, shown to 1 decimal. Hidden reviews are excluded. No reviews shows "No reviews yet". Star distribution always sums to the review count.
- Data schema v2 adds 24 fictional extra providers (30 total) and demo reviews with sub-scores, all flagged `demo`. Existing browsers migrate once, without losing changes.

## Tested (jsdom smoke test, not a real browser)
Combined filters vs brute-force check, case/whitespace-insensitive search, index refresh after edits, distribution totals, hidden-review exclusion, compare tray, 3 charts, pagination, empty state.

## Not yet built from the advanced spec
Multi-step booking wizard with waitlist and saved addresses, price snapshot and coupons, rating sub-scores in the review form, provider profile tabs (calendar, portfolio), audit log, admin global search, dark mode, full Urdu/RTL, separate HTML files per page.
