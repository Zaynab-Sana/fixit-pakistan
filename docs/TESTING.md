# API testing guide

## Before you start
1. In `backend`: `npm run seed` (once), then `npm start`. Leave that window open.
2. In Postman choose **Import** and select `postman/FixIt-Pakistan.postman_collection.json`. No environment file is needed; settings are collection variables.
3. Open the collection, choose **Run**, keep the order and start the run. Folder 08 is for manual use: one of its requests is skipped unless you set `resetToken`.

## How authentication works
There is no token to copy. Signing in sets an HttpOnly cookie, and Postman sends it back automatically. Signing in as someone else replaces it, which is why the collection signs in again before changing roles. To send one request on its own, first send the matching "Sign in as ..." request.

## Expected results
Every request checks its status code; several also check the response. The run creates new accounts each time (`pm.customer.<time>@example.com`), so use a development database. `npm run seed -- --reset --yes` clears it afterwards.

Errors have one shape:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Enter a valid email address.", "fields": { "email": "Enter a valid email address." } } }
```

| Status | Meaning |
| --- | --- |
| 400 | Invalid input |
| 401 | Not signed in, or the session expired |
| 403 | Signed in but not allowed, or account suspended |
| 404 | Not found, or not yours |
| 409 | Conflicts with a rule: slot taken, wrong status, duplicate |
| 429 | Too many requests (10 failed sign-ins in 15 minutes) |

## Automated tests
`npm test` runs the automated tests. They need their own database with `test` in its name, and **they erase it**. In PowerShell, inside `backend`:

```powershell
$env:TEST_MONGODB_URI="mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/fixit_test?retryWrites=true&w=majority"
npm test
```

## All requests
Paths start with `http://localhost:5000/api/v1`. `{{name}}` is a value the collection fills in.

### 01 Setup and public

Health, catalogue and public forms. The first request creates fresh e-mail addresses, so the collection can be run again and again.

| Request | Method and path | Access | Body | Expected |
| --- | --- | --- | --- | --- |
| Health | GET `/health` | Public | - | 200: status ok, database connected |
| Meta (cities, slots, types) | GET `/meta` | Public | - | 200: cities, neighbourhoods, slots, paymentMethods, complaintTypes |
| Categories | GET `/categories` | Public | - | 200: items with provider counts |
| Platform statistics | GET `/stats` | Public | - | 200: providers, averageRating, bookings |
| Contact form | POST `/contact` | Public | `{"name": "Postman Visitor", "email": "visitor@example.com", "message": "Testing the contact form."}` | 201: reference SUP-n |
| Newsletter | POST `/newsletter` | Public | `{"email": "news.{{run}}@example.com"}` | 201: subscribed (demo) |
| Validation error example | POST `/auth/register` | Public | `{"name": "A", "email": "bad", "password": "1", "city": "Lahore", "acceptTerms": true}` | 400: error.code VALIDATION_ERROR with error.fields |
| Admin route without signing in | GET `/admin/overview` | Public | - | 401: UNAUTHENTICATED |

### 02 Accounts and approval

Registers a provider and a customer, then the admin approves the provider.

| Request | Method and path | Access | Body | Expected |
| --- | --- | --- | --- | --- |
| Register provider | POST `/auth/register-provider` | Public | `{"name": "Postman Electric {{run}}", "email": "{{providerEmail}}", "password": "{{password}}", "city": "Lahore", "neighbourhood": "DHA", "category": "{{categoryName}}", "experienceYears": 5, "basePrice": 1000, "bio": "Wiring and fittings for homes.", "acceptTerms": true}` | 201: provider.status Pending |
| Pending provider cannot use provider tools | GET `/provider/services` | Pending provider | - | 403: PROVIDER_NOT_APPROVED |
| Sign in as admin | POST `/auth/login` | Public | `{"email": "{{adminEmail}}", "password": "{{adminPassword}}"}` | 200: admin user; sets the session cookie |
| List pending applications | GET `/admin/providers?status=Pending&limit=100` | Admin | - | 200: the new application is listed |
| Request more information | PATCH `/admin/providers/{{providerId}}/status` | Admin | `{"status": "Info Requested", "reason": "Please add your skills."}` | 200: status Info Requested |
| Sign in as provider | POST `/auth/login` | Public | `{"email": "{{providerEmail}}", "password": "{{password}}"}` | 200: provider user; sets the session cookie |
| My application | GET `/provider/profile` | Provider | - | 200: status and statusReason |
| Update provider profile | PATCH `/provider/profile` | Provider | `{"skills": ["wiring", "breaker repair"], "availableNow": true}` | 200: updated profile |
| Resubmit application | POST `/provider/resubmit` | Provider | - | 200: status Pending |
| Sign in as admin | POST `/auth/login` | Public | `{"email": "{{adminEmail}}", "password": "{{adminPassword}}"}` | 200: admin user; sets the session cookie |
| Approve provider | PATCH `/admin/providers/{{providerId}}/status` | Admin | `{"status": "Approved"}` | 200: status Approved |
| Register customer | POST `/auth/register` | Public | `{"name": "Postman Customer", "email": "{{customerEmail}}", "password": "{{password}}", "city": "Lahore", "acceptTerms": true}` | 201: user.role customer; signs in |
| Current user | GET `/auth/me` | Signed in | - | 200: user object without password fields |
| Update profile | PATCH `/auth/me` | Signed in | `{"phone": "0300 0000000"}` | 200: updated user |
| Change password | PATCH `/auth/password` | Signed in | `{"currentPassword": "{{password}}", "newPassword": "Changed1!"}` | 200: new cookie issued |
| Customer cannot open admin data | GET `/admin/users` | Customer | - | 403: FORBIDDEN |

### 03 Provider tools

Services, availability, calendar. Note: the provider was given a new account above, so the customer password variable is separate from this one.

| Request | Method and path | Access | Body | Expected |
| --- | --- | --- | --- | --- |
| Sign in as provider | POST `/auth/login` | Public | `{"email": "{{providerEmail}}", "password": "Passw0rd!"}` | 200: provider user; sets the session cookie |
| My services | GET `/provider/services` | Provider | - | 200: two starter services |
| Add service | POST `/provider/services` | Provider | `{"name": "Fan repair", "price": 800, "minutes": 45}` | 201: the new service |
| Edit service | PATCH `/provider/services/{{serviceId}}` | Provider | `{"price": 900}` | 200: price 900 |
| Add a temporary service | POST `/provider/services` | Provider | `{"name": "Temporary job", "price": 500, "minutes": 30}` | 201: created |
| Delete service | DELETE `/provider/services/{{tempServiceId}}` | Provider | - | 204: no content |
| Set availability | PUT `/provider/availability` | Provider | `{"days": [0, 1, 2, 3, 4, 5, 6], "start": "09:00", "end": "17:00", "maxPerDay": 5, "offDates": []}` | 200: saved settings |
| Get availability | GET `/provider/availability` | Provider | - | 200: days, start, end, maxPerDay, offDates |
| Calendar (14 days) | GET `/provider/calendar` | Provider | - | 200: days with bookings |

### 04 Search and comparison

Public search. All filters are optional query parameters.

| Request | Method and path | Access | Body | Expected |
| --- | --- | --- | --- | --- |
| Search with filters | GET `/providers?q=electric&city=Lahore&neighbourhood=DHA&maxPrice=5000&minExp=3&available=true&sort=low&page=1&limit=8` | Public | - | 200: items, total, page, pages |
| Search: minimum rating, sorted by rating | GET `/providers?minRating=4&sort=rating` | Public | - | 200: only providers rated 4 or higher |
| Search: no results | GET `/providers?q=zzzzzz` | Public | - | 200: total 0, empty items |
| Suggestions | GET `/providers/suggest?q=wir` | Public | - | 200: matching names, categories and skills |
| Provider detail | GET `/providers/{{providerId}}` | Public | - | 200: provider, services, rating distribution |
| Compare | GET `/providers/compare?ids={{providerId}}` | Public | - | 200: 1 to 3 providers, comma separated |
| Free slots | GET `/providers/{{providerId}}/slots?date={{date1}}` | Public | - | 200: slots array |

### 05 Bookings and payments

Booking, conflicts, simulated payment (fail then retry), status changes and receipts. No real money is involved.

| Request | Method and path | Access | Body | Expected |
| --- | --- | --- | --- | --- |
| Sign in as customer | POST `/auth/login` | Public | `{"email": "{{customerEmail}}", "password": "{{password}}"}` | 200: customer user; sets the session cookie |
| Save provider | PUT `/saved/{{providerId}}` | Customer | - | 204: no content |
| Saved providers | GET `/saved` | Customer | - | 200: items |
| Create booking | POST `/bookings` | Customer | `{"providerId": "{{providerId}}", "serviceId": "{{serviceId}}", "date": "{{date1}}", "slot": "09:00", "address": "House 1, DHA Lahore", "problem": "Fan not working", "method": "Easypaisa Demo"}` | 201: booking with number FIX-year-n and price snapshot |
| Same slot again is refused | POST `/bookings` | Customer | `{"providerId": "{{providerId}}", "serviceId": "{{serviceId}}", "date": "{{date1}}", "slot": "09:00", "address": "House 1, DHA Lahore", "problem": "Fan not working", "method": "Cash"}` | 409: SLOT_UNAVAILABLE |
| Reschedule | PATCH `/bookings/{{bookingId}}/reschedule` | Customer | `{"date": "{{date2}}", "slot": "11:00"}` | 200: new date and slot |
| My bookings | GET `/bookings?limit=100` | Customer / Provider / Admin | - | 200: only records the signed-in user may see |
| One booking | GET `/bookings/{{bookingId}}` | Owner or Admin | - | 200: the booking |
| Payment that fails | POST `/bookings/{{bookingId}}/payments` | Customer | `{"simulateFailure": true}` | 201: paymentStatus Failed |
| Retry payment | POST `/bookings/{{bookingId}}/payments` | Customer | `{}` | 201: paymentStatus Paid, simulated true |
| Paying twice is refused | POST `/bookings/{{bookingId}}/payments` | Customer | `{}` | 409: ALREADY_PAID |
| Payment history | GET `/payments` | Customer / Provider / Admin | - | 200: own payments |
| Sign in as provider | POST `/auth/login` | Public | `{"email": "{{providerEmail}}", "password": "Passw0rd!"}` | 200: provider user; sets the session cookie |
| Accept | PATCH `/bookings/{{bookingId}}/status` | Provider | `{"status": "Confirmed"}` | 200: status Confirmed |
| Skipping a step is refused | PATCH `/bookings/{{bookingId}}/status` | Provider | `{"status": "Completed"}` | 409: BAD_TRANSITION |
| Start job | PATCH `/bookings/{{bookingId}}/status` | Provider | `{"status": "In Progress"}` | 200: status In Progress |
| Complete job | PATCH `/bookings/{{bookingId}}/status` | Provider | `{"status": "Completed"}` | 200: status Completed |
| Sign in as customer | POST `/auth/login` | Public | `{"email": "{{customerEmail}}", "password": "{{password}}"}` | 200: customer user; sets the session cookie |
| Receipt | GET `/bookings/{{bookingId}}/receipt` | Owner or Admin | - | 200: booking, payment, demo notice |
| Second booking (cash) | POST `/bookings` | Customer | `{"providerId": "{{providerId}}", "serviceId": "{{serviceId}}", "date": "{{date3}}", "slot": "09:00", "address": "House 1, DHA Lahore", "problem": "Fan not working", "method": "Cash"}` | 201: booking with number FIX-year-n and price snapshot |
| Third booking, to be cancelled | POST `/bookings` | Customer | `{"providerId": "{{providerId}}", "serviceId": "{{serviceId}}", "date": "{{date3}}", "slot": "11:00", "address": "House 1, DHA Lahore", "problem": "Fan not working", "method": "JazzCash Demo"}` | 201: booking with number FIX-year-n and price snapshot |
| Pay the third booking | POST `/bookings/{{cancelBookingId}}/payments` | Customer | `{}` | 201: Paid |
| Cancel paid booking (creates refund request) | PATCH `/bookings/{{cancelBookingId}}/status` | Customer | `{"status": "Cancelled"}` | 200: status Cancelled |
| Sign in as provider | POST `/auth/login` | Public | `{"email": "{{providerEmail}}", "password": "Passw0rd!"}` | 200: provider user; sets the session cookie |
| Cash job: Confirmed | PATCH `/bookings/{{cashBookingId}}/status` | Provider | `{"status": "Confirmed"}` | 200: status Confirmed |
| Cash job: In Progress | PATCH `/bookings/{{cashBookingId}}/status` | Provider | `{"status": "In Progress"}` | 200: status In Progress |
| Cash job: Completed | PATCH `/bookings/{{cashBookingId}}/status` | Provider | `{"status": "Completed"}` | 200: status Completed |
| Record cash collected | POST `/bookings/{{cashBookingId}}/cash-collected` | Provider | - | 201: paymentStatus Paid |

### 06 Refunds, reviews and support

Refunds, review with sub-scores, moderation, notifications and complaints.

| Request | Method and path | Access | Body | Expected |
| --- | --- | --- | --- | --- |
| Sign in as customer | POST `/auth/login` | Public | `{"email": "{{customerEmail}}", "password": "{{password}}"}` | 200: customer user; sets the session cookie |
| Request refund | POST `/refunds` | Customer | `{"bookingId": "{{cashBookingId}}", "reason": "Work was incomplete"}` | 201: status Requested |
| Review completed booking | POST `/reviews` | Customer | `{"bookingId": "{{bookingId}}", "stars": 4, "work": 5, "punct": 3, "comm": 4, "value": 4, "text": "Good work"}` | 201: the review |
| My reviews | GET `/reviews/mine` | Customer or Provider | - | 200: items |
| Public reviews of a provider | GET `/providers/{{providerId}}/reviews` | Public | - | 200: published reviews only |
| Submit complaint | POST `/complaints` | Customer | `{"bookingId": "{{bookingId}}", "type": "Service quality", "description": "The fan is still noisy."}` | 201: number CMP-n |
| My complaints | GET `/complaints` | Customer or Admin | - | 200: items |
| Notifications | GET `/notifications` | Signed in | - | 200: items and unread count |
| Mark one read | PATCH `/notifications/{{noteId}}/read` | Owner | - | 204: no content |
| Mark all read | PATCH `/notifications/read-all` | Signed in | - | 204: no content |
| Delete notification | DELETE `/notifications/{{noteId}}` | Owner | - | 204: no content |
| Remove saved provider | DELETE `/saved/{{providerId}}` | Customer | - | 204: no content |
| Sign in as provider | POST `/auth/login` | Public | `{"email": "{{providerEmail}}", "password": "Passw0rd!"}` | 200: provider user; sets the session cookie |
| Report a review | POST `/reviews/{{reviewId}}/report` | Provider | - | 204: no content |
| Earnings | GET `/provider/earnings` | Provider | - | 200: total, available, pendingPayments |
| Request payout | POST `/provider/payouts` | Provider | - | 201: PO-n, status Requested |
| Payout history | GET `/provider/payouts` | Provider | - | 200: items |

### 07 Admin

Administration, moderation, reports and CSV export.

| Request | Method and path | Access | Body | Expected |
| --- | --- | --- | --- | --- |
| Sign in as admin | POST `/auth/login` | Public | `{"email": "{{adminEmail}}", "password": "{{adminPassword}}"}` | 200: admin user; sets the session cookie |
| Overview | GET `/admin/overview` | Admin | - | 200: counts and bookingsByCategory |
| Search users | GET `/admin/users?q={{customerEmail}}` | Admin | - | 200: one user |
| One user | GET `/admin/users/{{userId}}` | Admin | - | 200: user with booking count |
| Refund requests | GET `/refunds?status=Requested` | Customer or Admin | - | 200: items |
| Approve refund | PATCH `/admin/refunds/{{refundId}}` | Admin | `{"decision": "Refunded", "note": "Approved in testing"}` | 200: status Refunded |
| Payout requests | GET `/admin/payouts?status=Requested` | Admin | - | 200: items |
| Approve payout | PATCH `/admin/payouts/{{payoutId}}` | Admin | `{"status": "Approved"}` | 200: status Approved |
| Update complaint | PATCH `/admin/complaints/{{complaintId}}` | Admin | `{"status": "Resolved", "priority": "High", "adminNote": "Visit arranged"}` | 200: updated complaint |
| Reported reviews | GET `/admin/reviews?reported=true` | Admin | - | 200: includes the reported review |
| Hide review | PATCH `/admin/reviews/{{reviewId}}/visibility` | Admin | `{"hidden": true}` | 200: rating is recalculated |
| Hidden review is gone from public list | GET `/providers/{{providerId}}/reviews` | Public | - | 200: total 0 |
| Restore review | PATCH `/admin/reviews/{{reviewId}}/visibility` | Admin | `{"hidden": false}` | 200: visible again |
| Categories (all) | GET `/admin/categories` | Admin | - | 200: active and inactive |
| Add category | POST `/admin/categories` | Admin | `{"name": "Postman {{run}}"}` | 201: created |
| Deactivate category | PATCH `/admin/categories/{{categoryId}}` | Admin | `{"active": false}` | 200: active false |
| Delete unused category | DELETE `/admin/categories/{{categoryId}}` | Admin | - | 204: no content |
| Booking report | GET `/admin/reports/bookings?status=Completed` | Admin | - | 200: items, total, value, completed |
| Export CSV | GET `/admin/reports/bookings.csv` | Admin | - | 200: text/csv download |
| Contact messages | GET `/admin/contact-messages` | Admin | - | 200: items |
| Suspend the test customer | PATCH `/admin/users/{{userId}}/status` | Admin | `{"suspended": true}` | 200: suspended true |
| Suspended user cannot sign in | POST `/auth/login` | Public | `{"email": "{{customerEmail}}", "password": "{{password}}"}` | 403: SUSPENDED |
| Sign in as admin | POST `/auth/login` | Public | `{"email": "{{adminEmail}}", "password": "{{adminPassword}}"}` | 200: admin user; sets the session cookie |
| Reactivate | PATCH `/admin/users/{{userId}}/status` | Admin | `{"suspended": false}` | 200: suspended false |
| Sign out | POST `/auth/logout` | Signed in | - | 204: cookie cleared |
| After sign out | GET `/auth/me` | Public | - | 401: UNAUTHENTICATED |

### 08 Password reset (manual)

1. Send "Forgot password". 2. Copy the 64-character token from the link printed in the server terminal into the collection variable resetToken. 3. Send "Reset password". The second request is skipped while resetToken is empty.

| Request | Method and path | Access | Body | Expected |
| --- | --- | --- | --- | --- |
| Forgot password | POST `/auth/forgot-password` | Public | `{"email": "{{customerEmail}}"}` | 200: same message whether or not the e-mail exists |
| Reset password | POST `/auth/reset-password` | Public | `{"token": "{{resetToken}}", "password": "Reset123!"}` | 200: password changed; the link works once |
