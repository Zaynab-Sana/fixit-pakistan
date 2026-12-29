# FixIt Pakistan API

Base URL: `http://localhost:5000/api/v1`. Requests and responses are JSON, except the CSV export.

## Authentication
Signing in or registering sets an HttpOnly cookie named `fixit_token` (SameSite=Strict, 8 hours by default). Send it with later requests; browsers and Postman do this automatically. There is no token in the response body. Browser requests that change data from another origin are refused.

## Conventions
- Records have a string `id`. Money is whole rupees. Dates are `YYYY-MM-DD` in Pakistan time; slots are 09:00, 11:00, 13:00, 15:00 or 17:00.
- Lists return `{ items, total, page, pages }` and accept `page` and `limit` (maximum 100).
- Errors return `{ "error": { "code", "message", "fields" } }`.
- Unknown fields in a request body are rejected. Unknown query parameters are ignored.

| Status | Common codes |
| --- | --- |
| 400 | VALIDATION_ERROR, BAD_INPUT, BAD_JSON, BAD_ID, BAD_PASSWORD, BAD_RESET_TOKEN |
| 401 | UNAUTHENTICATED, SESSION_EXPIRED, BAD_CREDENTIALS |
| 403 | FORBIDDEN, SUSPENDED, PROVIDER_NOT_APPROVED, BAD_ORIGIN |
| 404 | NOT_FOUND |
| 409 | SLOT_UNAVAILABLE, BAD_TRANSITION, ALREADY_PAID, EMAIL_TAKEN, DUPLICATE and other rule conflicts |
| 429 | RATE_LIMITED |
| 500 | SERVER_ERROR |

Examples below are real responses from a test run. Long lists and text are shortened.

## Health

### GET /health
Access: public.

```json
{"status":"ok","database":"connected"}
```

## Authentication

### POST /auth/register
Access: public.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `name` | yes | string (min 2 chars, max 80 chars) |
| `email` | yes | email address |
| `password` | yes | 8 characters to 72 bytes |
| `city` | yes | a supported city (see `/meta`) |
| `phone` | no | phone number, 7 to 20 characters, or empty |
| `acceptTerms` | yes | must be true |

Response: **201**

```json
{
  "user": {
    "id": "6b2ed2479f8547a75c093232",
    "name": "Postman Customer",
    "email": "pm.customer.1798230596899@example.com",
    "role": "customer",
    "phone": "",
    "city": "Lahore",
    "suspended": false,
    "createdAt": "2026-12-25T20:29:59.402Z"
  },
  "provider": null
}
```

Example refusal: **400** `VALIDATION_ERROR`: Enter your name.

### POST /auth/register-provider
Access: public.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `name` | yes | string (min 2 chars, max 80 chars) |
| `email` | yes | email address |
| `password` | yes | 8 characters to 72 bytes |
| `city` | yes | a supported city (see `/meta`) |
| `phone` | no | phone number, 7 to 20 characters, or empty |
| `acceptTerms` | yes | must be true |
| `category` | yes | string (min 3 chars, max 50 chars) |
| `neighbourhood` | no | string (max 60 chars) |
| `experienceYears` | yes | integer (min 0, max 50) |
| `basePrice` | yes | integer (min 200, max 1000000) |
| `bio` | yes | string (min 10 chars, max 1000 chars) |

Response: **201**

```json
{
  "user": {
    "id": "6b2ed2459f8547a75c093229",
    "name": "Postman Electric 1798230596899",
    "email": "pm.provider.1798230596899@example.com",
    "role": "provider",
    "phone": "",
    "city": "Lahore",
    "suspended": false,
    "createdAt": "2026-12-25T20:29:57.638Z"
  },
  "provider": {
    "id": "6b2ed2459f8547a75c09322a",
    "status": "Pending",
    "statusReason": "",
    "category": "Electrical",
    "city": "Lahore",
    "neighbourhood": "DHA",
    "basePrice": 1000,
    "experienceYears": 5,
    "bio": "Wiring and fittings for homes.",
    "availableNow": true
  }
}
```

### POST /auth/login
Access: public.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `email` | yes | email address |
| `password` | yes | your password |

Response: **200**

```json
{
  "user": {
    "id": "6b2ed23efb6f834525a92d4c",
    "name": "Admin",
    "email": "admin@fixit.demo",
    "role": "admin",
    "phone": "",
    "city": "Lahore",
    "suspended": false,
    "createdAt": "2026-12-25T20:29:50.398Z"
  },
  "provider": null
}
```

Example refusal: **403** `SUSPENDED`: This account is suspended.

### POST /auth/forgot-password
Access: public.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `email` | yes | email address |

Response: **200**

```json
{
  "message": "If that email is registered, a reset link has been created."
}
```

### POST /auth/reset-password
Access: public.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `token` | yes | string |
| `password` | yes | 8 characters to 72 bytes |

Response: **200**

```json
{ "message": "Password changed. Please sign in." }
```

### POST /auth/logout
Access: any signed-in user.

Response: **204**, no content.

### GET /auth/me
Access: any signed-in user.

Response: **200**

```json
{
  "user": {
    "id": "6b2ed2479f8547a75c093232",
    "name": "Postman Customer",
    "email": "pm.customer.1798230596899@example.com",
    "role": "customer",
    "phone": "",
    "city": "Lahore",
    "suspended": false,
    "createdAt": "2026-12-25T20:29:59.402Z"
  },
  "provider": null
}
```

Example refusal: **401** `UNAUTHENTICATED`: Please sign in.

### PATCH /auth/me
Access: any signed-in user.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `name` | no | string (min 2 chars, max 80 chars) |
| `phone` | no | phone number, 7 to 20 characters, or empty |
| `city` | no | a supported city (see `/meta`) |

Response: **200**

```json
{
  "user": {
    "id": "6b2ed2479f8547a75c093232",
    "name": "Postman Customer",
    "email": "pm.customer.1798230596899@example.com",
    "role": "customer",
    "phone": "0300 0000000",
    "city": "Lahore",
    "suspended": false,
    "createdAt": "2026-12-25T20:29:59.402Z"
  },
  "provider": null
}
```

### PATCH /auth/password
Access: any signed-in user.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `currentPassword` | yes | string (min 1 chars, max 200 chars) |
| `newPassword` | yes | 8 characters to 72 bytes |

Response: **200**

```json
{
  "user": {
    "id": "6b2ed2479f8547a75c093232",
    "name": "Postman Customer",
    "email": "pm.customer.1798230596899@example.com",
    "role": "customer",
    "phone": "0300 0000000",
    "city": "Lahore",
    "suspended": false,
    "createdAt": "2026-12-25T20:29:59.402Z"
  },
  "provider": null
}
```

## Public catalogue and forms

### GET /meta
Access: public.

Response: **200**

```json
{
  "cities": [
    "Lahore"
  ],
  "neighbourhoods": {
    "Lahore": [
      "DHA"
    ],
    "Islamabad": [
      "F-7"
    ],
    "Rawalpindi": [
      "Bahria Town"
    ],
    "Karachi": [
      "Clifton"
    ],
    "Faisalabad": [
      "Madina Town"
    ],
    "Multan": [
      "Cantt"
    ],
    "Peshawar": [
      "Hayatabad"
    ]
  },
  "slots": [
    "09:00"
  ],
  "paymentMethods": [
    "Cash"
  ],
  "complaintTypes": [
    "Provider did not arrive"
  ]
}
```

### GET /categories
Access: public.

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed23efb6f834525a92d40",
      "name": "AC & HVAC",
      "icon": "snow",
      "description": "Installation, gas refill and servicing",
      "providers": 3
    }
  ]
}
```

### GET /stats
Access: public.

Response: **200**

```json
{
  "providers": 28,
  "averageRating": 4.4888059701492535,
  "bookings": 8,
  "providersByCity": {
    "Faisalabad": 3,
    "Multan": 3,
    "Lahore": 7,
    "Islamabad": 5,
    "Rawalpindi": 4,
    "Karachi": 3,
    "Peshawar": 3
  }
}
```

### GET /providers
Access: public.

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `page` | no | integer (min 1, max 10000) |
| `limit` | no | integer (min 1, max 100) |
| `q` | no | string (max 100 chars) |
| `category` | no | string (max 50 chars) |
| `city` | no | a supported city (see `/meta`) |
| `neighbourhood` | no | string (max 60 chars) |
| `minRating` | no | number (min 0, max 5) |
| `maxPrice` | no | number (min 0, max 10000000) |
| `minExp` | no | number (min 0, max 50) |
| `available` | no | `true` or `false` |
| `sort` | no | one of `rating`, `rel`, `reviews`, `low`, `high`, `exp` |

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed2459f8547a75c09322a",
      "name": "Postman Electric 1798230596899",
      "category": "Electrical",
      "categoryIcon": "lightning-charge",
      "city": "Lahore",
      "neighbourhood": "DHA",
      "price": 1000,
      "experienceYears": 5,
      "skills": [
        "wiring"
      ],
      "bio": "Wiring and fittings for homes.",
      "availableNow": true,
      "status": "Approved",
      "rating": null,
      "reviewCount": 0,
      "subRatings": {
        "work": null,
        "punct": null,
        "comm": null,
        "value": null
      },
      "isDemo": false
    }
  ],
  "total": 1,
  "page": 1,
  "pages": 1
}
```

### GET /providers/suggest
Access: public.

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `q` | no | string (max 100 chars) |

Response: **200**

```json
{
  "items": [
    "Saad Wiring Works"
  ]
}
```

### GET /providers/compare
Access: public.

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `ids` | yes | 1 to 3 record ids, comma separated |

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed2459f8547a75c09322a",
      "name": "Postman Electric 1798230596899",
      "category": "Electrical",
      "categoryIcon": "lightning-charge",
      "city": "Lahore",
      "neighbourhood": "DHA",
      "price": 1000,
      "experienceYears": 5,
      "skills": [
        "wiring"
      ],
      "bio": "Wiring and fittings for homes.",
      "availableNow": true,
      "status": "Approved",
      "rating": null,
      "reviewCount": 0,
      "subRatings": {
        "work": null,
        "punct": null,
        "comm": null,
        "value": null
      },
      "isDemo": false
    }
  ]
}
```

### GET /providers/:id
Access: public.

Response: **200**

```json
{
  "provider": {
    "id": "6b2ed2459f8547a75c09322a",
    "name": "Postman Electric 1798230596899",
    "category": "Electrical",
    "categoryIcon": "lightning-charge",
    "city": "Lahore",
    "neighbourhood": "DHA",
    "price": 1000,
    "experienceYears": 5,
    "skills": [
      "wiring"
    ],
    "bio": "Wiring and fittings for homes.",
    "availableNow": true,
    "status": "Approved",
    "rating": null,
    "reviewCount": 0,
    "subRatings": {
      "work": null,
      "punct": null,
      "comm": null,
      "value": null
    },
    "isDemo": false
  },
  "services": [
    {
      "id": "6b2ed2459f8547a75c09322c",
      "name": "Electrical repair",
      "price": 1000,
      "minutes": 60
    }
  ],
  "distribution": {
    "1": 0,
    "2": 0,
    "3": 0,
    "4": 0,
    "5": 0
  }
}
```

### GET /providers/:id/reviews
Access: public.

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `page` | no | integer (min 1, max 10000) |
| `limit` | no | integer (min 1, max 100) |

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed24b9f8547a75c093259",
      "customerName": "Postman Customer",
      "stars": 4,
      "work": 5,
      "punct": 3,
      "comm": 4,
      "value": 4,
      "text": "Good work",
      "createdAt": "2026-12-25T20:30:03.992Z",
      "isDemo": false
    }
  ],
  "total": 1,
  "page": 1,
  "pages": 1
}
```

### GET /providers/:id/slots
Access: public.

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `date` | yes | date `YYYY-MM-DD` |

Response: **200**

```json
{
  "date": "2026-12-29",
  "slots": [
    "09:00"
  ]
}
```

### POST /contact
Access: public.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `name` | yes | string (min 2 chars, max 80 chars) |
| `email` | yes | email address |
| `message` | yes | string (min 10 chars, max 2000 chars) |

Response: **201**

```json
{
  "reference": "SUP-1002"
}
```

### POST /newsletter
Access: public.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `email` | yes | email address |

Response: **201**

```json
{
  "message": "Subscribed (demo). No email was sent."
}
```

## Bookings, payments and account features

### POST /bookings
Access: customer.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `providerId` | yes | record id |
| `serviceId` | yes | record id |
| `date` | yes | date `YYYY-MM-DD` |
| `slot` | yes | one of `09:00`, `11:00`, `13:00`, `15:00`, `17:00` |
| `address` | yes | string (min 5 chars, max 200 chars) |
| `problem` | yes | string (min 5 chars, max 1000 chars) |
| `method` | yes | one of `Cash`, `Easypaisa Demo`, `JazzCash Demo` |

Response: **201**

```json
{
  "id": "6b2ed2499f8547a75c093235",
  "number": "FIX-2026-1054",
  "customer": "6b2ed2479f8547a75c093232",
  "provider": "6b2ed2459f8547a75c09322a",
  "service": "6b2ed2489f8547a75c093233",
  "serviceName": "Fan repair",
  "categoryName": "Electrical",
  "providerName": "Postman Electric 1798230596899",
  "customerName": "Postman Customer",
  "price": 900,
  "date": "2026-12-29",
  "slot": "09:00",
  "address": "House 1, DHA Lahore",
  "problem": "Fan not working",
  "method": "Easypaisa Demo",
  "paymentStatus": "Unpaid",
  "status": "Pending",
  "createdAt": "2026-12-25T20:30:01.586Z",
  "updatedAt": "2026-12-25T20:30:01.586Z",
  "isDemo": false,
  "reviewed": false,
  "refundStatus": null
}
```

Example refusal: **409** `SLOT_UNAVAILABLE`: No free slot at that time. Choose another date or time.

### GET /bookings
Access: any signed-in user (own records; admin sees all where relevant).

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `page` | no | integer (min 1, max 10000) |
| `limit` | no | integer (min 1, max 100) |
| `q` | no | string (max 100 chars) |
| `status` | no | one of `Pending`, `Confirmed`, `In Progress`, `Completed`, `Cancelled` |
| `category` | no | string (max 50 chars) |
| `from` | no | date `YYYY-MM-DD` |
| `to` | no | date `YYYY-MM-DD` |

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed2499f8547a75c093235",
      "number": "FIX-2026-1054",
      "customer": "6b2ed2479f8547a75c093232",
      "provider": "6b2ed2459f8547a75c09322a",
      "service": "6b2ed2489f8547a75c093233",
      "serviceName": "Fan repair",
      "categoryName": "Electrical",
      "providerName": "Postman Electric 1798230596899",
      "customerName": "Postman Customer",
      "price": 900,
      "date": "2026-12-30",
      "slot": "11:00",
      "address": "House 1, DHA Lahore",
      "problem": "Fan not working",
      "method": "Easypaisa Demo",
      "paymentStatus": "Unpaid",
      "status": "Pending",
      "createdAt": "2026-12-25T20:30:01.586Z",
      "updatedAt": "2026-12-25T20:30:01.690Z",
      "isDemo": false,
      "reviewed": false,
      "refundStatus": null
    }
  ],
  "total": 1,
  "page": 1,
  "pages": 1
}
```

### GET /bookings/:id
Access: any signed-in user (own records; admin sees all where relevant).

Response: **200**

```json
{
  "id": "6b2ed2499f8547a75c093235",
  "number": "FIX-2026-1054",
  "customer": "6b2ed2479f8547a75c093232",
  "provider": "6b2ed2459f8547a75c09322a",
  "service": "6b2ed2489f8547a75c093233",
  "serviceName": "Fan repair",
  "categoryName": "Electrical",
  "providerName": "Postman Electric 1798230596899",
  "customerName": "Postman Customer",
  "price": 900,
  "date": "2026-12-30",
  "slot": "11:00",
  "address": "House 1, DHA Lahore",
  "problem": "Fan not working",
  "method": "Easypaisa Demo",
  "paymentStatus": "Unpaid",
  "status": "Pending",
  "createdAt": "2026-12-25T20:30:01.586Z",
  "updatedAt": "2026-12-25T20:30:01.690Z",
  "isDemo": false,
  "reviewed": false,
  "refundStatus": null
}
```

### GET /bookings/:id/receipt
Access: any signed-in user (own records; admin sees all where relevant).

Response: **200**

```json
{
  "booking": {
    "id": "6b2ed2499f8547a75c093235",
    "number": "FIX-2026-1054",
    "customer": "6b2ed2479f8547a75c093232",
    "provider": "6b2ed2459f8547a75c09322a",
    "service": "6b2ed2489f8547a75c093233",
    "serviceName": "Fan repair",
    "categoryName": "Electrical",
    "providerName": "Postman Electric 1798230596899",
    "customerName": "Postman Customer",
    "price": 900,
    "date": "2026-12-30",
    "slot": "11:00",
    "address": "House 1, DHA Lahore",
    "problem": "Fan not working",
    "method": "Easypaisa Demo",
    "paymentStatus": "Paid",
    "status": "Completed",
    "createdAt": "2026-12-25T20:30:01.586Z",
    "updatedAt": "2026-12-25T20:30:02.422Z",
    "isDemo": false,
    "reviewed": false,
    "refundStatus": null
  },
  "payment": {
    "id": "6b2ed2499f8547a75c09323a",
    "number": "TX-1008",
    "booking": "6b2ed2499f8547a75c093235",
    "amount": 900,
    "method": "Easypaisa Demo",
    "status": "Success",
    "gateway": "simulated",
    "gatewayRef": "SIM-f6b22417-3972-4bfb-96c3-ce1250b0832e",
    "paidAt": "2026-12-25T20:30:01.836Z",
    "createdAt": "2026-12-25T20:30:01.836Z",
    "updatedAt": "2026-12-25T20:30:01.836Z",
    "isDemo": false
  },
  "notice": "Demo receipt. No real payment was taken."
}
```

### PATCH /bookings/:id/status
Access: any signed-in user (own records; admin sees all where relevant).

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `status` | yes | one of `Pending`, `Confirmed`, `In Progress`, `Completed`, `Cancelled` |
| `reason` | no | string (max 200 chars) |

Response: **200**

```json
{
  "id": "6b2ed2499f8547a75c093235",
  "number": "FIX-2026-1054",
  "customer": "6b2ed2479f8547a75c093232",
  "provider": "6b2ed2459f8547a75c09322a",
  "service": "6b2ed2489f8547a75c093233",
  "serviceName": "Fan repair",
  "categoryName": "Electrical",
  "providerName": "Postman Electric 1798230596899",
  "customerName": "Postman Customer",
  "price": 900,
  "date": "2026-12-30",
  "slot": "11:00",
  "address": "House 1, DHA Lahore",
  "problem": "Fan not working",
  "method": "Easypaisa Demo",
  "paymentStatus": "Paid",
  "status": "Confirmed",
  "createdAt": "2026-12-25T20:30:01.586Z",
  "updatedAt": "2026-12-25T20:30:02.289Z",
  "isDemo": false,
  "reviewed": false,
  "refundStatus": null
}
```

Example refusal: **409** `BAD_TRANSITION`: A Confirmed booking cannot be changed to Completed.

### PATCH /bookings/:id/reschedule
Access: customer.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `date` | yes | date `YYYY-MM-DD` |
| `slot` | no | one of `09:00`, `11:00`, `13:00`, `15:00`, `17:00` |

Response: **200**

```json
{
  "id": "6b2ed2499f8547a75c093235",
  "number": "FIX-2026-1054",
  "customer": "6b2ed2479f8547a75c093232",
  "provider": "6b2ed2459f8547a75c09322a",
  "service": "6b2ed2489f8547a75c093233",
  "serviceName": "Fan repair",
  "categoryName": "Electrical",
  "providerName": "Postman Electric 1798230596899",
  "customerName": "Postman Customer",
  "price": 900,
  "date": "2026-12-30",
  "slot": "11:00",
  "address": "House 1, DHA Lahore",
  "problem": "Fan not working",
  "method": "Easypaisa Demo",
  "paymentStatus": "Unpaid",
  "status": "Pending",
  "createdAt": "2026-12-25T20:30:01.586Z",
  "updatedAt": "2026-12-25T20:30:01.690Z",
  "isDemo": false,
  "reviewed": false,
  "refundStatus": null
}
```

### POST /bookings/:id/payments
Access: customer.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `simulateFailure` | no | boolean |

Response: **201**

```json
{
  "payment": {
    "id": "6b2ed2499f8547a75c093239",
    "number": "TX-1007",
    "booking": "6b2ed2499f8547a75c093235",
    "amount": 900,
    "method": "Easypaisa Demo",
    "status": "Failed",
    "gateway": "simulated",
    "gatewayRef": "SIM-aacfeb2e-5a76-4c71-9cd0-aab26f79d32b",
    "createdAt": "2026-12-25T20:30:01.793Z",
    "updatedAt": "2026-12-25T20:30:01.793Z",
    "isDemo": false
  },
  "paymentStatus": "Failed",
  "simulated": true
}
```

Example refusal: **409** `ALREADY_PAID`: This booking is already paid.

### POST /bookings/:id/cash-collected
Access: approved provider.

Response: **201**

```json
{
  "payment": {
    "id": "6b2ed24b9f8547a75c093255",
    "number": "TX-1010",
    "booking": "6b2ed24a9f8547a75c093243",
    "amount": 900,
    "method": "Cash",
    "status": "Success",
    "gateway": "simulated",
    "gatewayRef": "CASH",
    "paidAt": "2026-12-25T20:30:03.565Z",
    "createdAt": "2026-12-25T20:30:03.565Z",
    "updatedAt": "2026-12-25T20:30:03.565Z",
    "isDemo": false
  },
  "paymentStatus": "Paid",
  "simulated": true
}
```

### GET /payments
Access: any signed-in user (own records; admin sees all where relevant).

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `page` | no | integer (min 1, max 10000) |
| `limit` | no | integer (min 1, max 100) |
| `status` | no | one of `Success`, `Failed` |

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed2499f8547a75c09323a",
      "number": "TX-1008",
      "booking": {
        "id": "6b2ed2499f8547a75c093235",
        "number": "FIX-2026-1054",
        "providerName": "Postman Electric 1798230596899",
        "customerName": "Postman Customer",
        "status": "Pending"
      },
      "amount": 900,
      "method": "Easypaisa Demo",
      "status": "Success",
      "gateway": "simulated",
      "gatewayRef": "SIM-f6b22417-3972-4bfb-96c3-ce1250b0832e",
      "paidAt": "2026-12-25T20:30:01.836Z",
      "createdAt": "2026-12-25T20:30:01.836Z",
      "updatedAt": "2026-12-25T20:30:01.836Z",
      "isDemo": false,
      "refund": null
    }
  ],
  "total": 2,
  "page": 1,
  "pages": 1
}
```

### POST /refunds
Access: customer.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `bookingId` | yes | record id |
| `reason` | no | string (max 500 chars) |

Response: **201**

```json
{
  "id": "6b2ed24b9f8547a75c093257",
  "status": "Requested"
}
```

### GET /refunds
Access: customer or admin.

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `page` | no | integer (min 1, max 10000) |
| `limit` | no | integer (min 1, max 100) |
| `status` | no | one of `Requested`, `Refunded`, `Rejected` |

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed24b9f8547a75c093257",
      "payment": "6b2ed24b9f8547a75c093255",
      "booking": {
        "id": "6b2ed24a9f8547a75c093243",
        "number": "FIX-2026-1056",
        "providerName": "Postman Electric 1798230596899",
        "customerName": "Postman Customer",
        "price": 900,
        "status": "Completed"
      },
      "customer": "6b2ed2479f8547a75c093232",
      "reason": "Work was incomplete",
      "status": "Requested",
      "note": "",
      "createdAt": "2026-12-25T20:30:03.957Z",
      "updatedAt": "2026-12-25T20:30:03.957Z",
      "isDemo": false
    }
  ],
  "total": 3,
  "page": 1,
  "pages": 1
}
```

### POST /reviews
Access: customer.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `bookingId` | yes | record id |
| `stars` | yes | integer (min 1, max 5) |
| `work` | yes | integer (min 1, max 5) |
| `punct` | yes | integer (min 1, max 5) |
| `comm` | yes | integer (min 1, max 5) |
| `value` | yes | integer (min 1, max 5) |
| `text` | no | string (max 1000 chars) |

Response: **201**

```json
{
  "id": "6b2ed24b9f8547a75c093259",
  "booking": "6b2ed2499f8547a75c093235",
  "customer": "6b2ed2479f8547a75c093232",
  "customerName": "Postman Customer",
  "provider": "6b2ed2459f8547a75c09322a",
  "stars": 4,
  "work": 5,
  "punct": 3,
  "comm": 4,
  "value": 4,
  "text": "Good work",
  "hidden": false,
  "reported": false,
  "createdAt": "2026-12-25T20:30:03.992Z",
  "updatedAt": "2026-12-25T20:30:03.992Z",
  "isDemo": false
}
```

### GET /reviews/mine
Access: customer or provider.

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `page` | no | integer (min 1, max 10000) |
| `limit` | no | integer (min 1, max 100) |

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed24b9f8547a75c093259",
      "customerName": "Postman Customer",
      "stars": 4,
      "work": 5,
      "punct": 3,
      "comm": 4,
      "value": 4,
      "text": "Good work",
      "createdAt": "2026-12-25T20:30:03.992Z",
      "isDemo": false,
      "hidden": false,
      "booking": "6b2ed2499f8547a75c093235",
      "providerName": "Postman Electric 1798230596899"
    }
  ],
  "total": 1,
  "page": 1,
  "pages": 1
}
```

### POST /reviews/:id/report
Access: approved provider.

Response: **204**, no content.

### GET /saved
Access: customer.

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed2459f8547a75c09322a",
      "name": "Postman Electric 1798230596899",
      "category": "Electrical",
      "categoryIcon": "lightning-charge",
      "city": "Lahore",
      "neighbourhood": "DHA",
      "price": 1000,
      "experienceYears": 5,
      "skills": [
        "wiring"
      ],
      "bio": "Wiring and fittings for homes.",
      "availableNow": true,
      "status": "Approved",
      "rating": null,
      "reviewCount": 0,
      "subRatings": {
        "work": null,
        "punct": null,
        "comm": null,
        "value": null
      },
      "isDemo": false
    }
  ]
}
```

### PUT /saved/:id
Access: customer.

Response: **204**, no content.

### DELETE /saved/:id
Access: customer.

Response: **204**, no content.

### GET /notifications
Access: any signed-in user (own records; admin sees all where relevant).

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `page` | no | integer (min 1, max 10000) |
| `limit` | no | integer (min 1, max 100) |

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed24b9f8547a75c093256",
      "user": "6b2ed2479f8547a75c093232",
      "message": "Cash payment recorded for FIX-2026-1056 (demo)",
      "type": "payment",
      "read": false,
      "createdAt": "2026-12-25T20:30:03.567Z",
      "updatedAt": "2026-12-25T20:30:03.567Z",
      "isDemo": false
    }
  ],
  "total": 10,
  "page": 1,
  "pages": 1,
  "unread": 10
}
```

### PATCH /notifications/read-all
Access: any signed-in user (own records; admin sees all where relevant).

Response: **204**, no content.

### PATCH /notifications/:id/read
Access: any signed-in user (own records; admin sees all where relevant).

Response: **204**, no content.

### DELETE /notifications/:id
Access: any signed-in user (own records; admin sees all where relevant).

Response: **204**, no content.

### POST /complaints
Access: customer.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `bookingId` | no | record id or empty |
| `type` | yes | one of `Provider did not arrive`, `Service quality`, `Incorrect pricing`, `Payment issue`, `Inappropriate behaviour`, `Other` |
| `description` | yes | string (min 10 chars, max 2000 chars) |

Response: **201**

```json
{
  "id": "6b2ed24c9f8547a75c09325b",
  "number": "CMP-1002",
  "customer": "6b2ed2479f8547a75c093232",
  "booking": "6b2ed2499f8547a75c093235",
  "type": "Service quality",
  "description": "The fan is still noisy.",
  "status": "Open",
  "priority": "Normal",
  "adminNote": "",
  "createdAt": "2026-12-25T20:30:04.090Z",
  "updatedAt": "2026-12-25T20:30:04.090Z",
  "isDemo": false
}
```

### GET /complaints
Access: customer or admin.

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `page` | no | integer (min 1, max 10000) |
| `limit` | no | integer (min 1, max 100) |
| `q` | no | string (max 100 chars) |
| `status` | no | one of `Open`, `Under Review`, `Waiting for Response`, `Resolved`, `Closed` |
| `priority` | no | one of `Low`, `Normal`, `High` |

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed24c9f8547a75c09325b",
      "number": "CMP-1002",
      "type": "Service quality",
      "description": "The fan is still noisy.",
      "status": "Open",
      "priority": "Normal",
      "adminNote": "",
      "createdAt": "2026-12-25T20:30:04.090Z",
      "updatedAt": "2026-12-25T20:30:04.090Z",
      "isDemo": false,
      "customerName": "Postman Customer",
      "bookingNumber": "FIX-2026-1054"
    }
  ],
  "total": 1,
  "page": 1,
  "pages": 1
}
```

## Provider

### GET /provider/profile
Access: provider (any application status).

Response: **200**

```json
{
  "id": "6b2ed2459f8547a75c09322a",
  "subRatings": {
    "work": null,
    "punct": null,
    "comm": null,
    "value": null
  },
  "displayName": "Postman Electric 1798230596899",
  "category": "Electrical",
  "city": "Lahore",
  "neighbourhood": "DHA",
  "basePrice": 1000,
  "experienceYears": 5,
  "skills": [],
  "bio": "Wiring and fittings for homes.",
  "availableNow": true,
  "status": "Info Requested",
  "statusReason": "Please add your skills.",
  "ratingCount": 0,
  "ratingSum": 0,
  "ratingAvg": null,
  "createdAt": "2026-12-25T20:29:57.645Z",
  "updatedAt": "2026-12-25T20:29:58.182Z",
  "isDemo": false
}
```

### PATCH /provider/profile
Access: provider (any application status).

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `basePrice` | no | integer (min 200, max 1000000) |
| `bio` | no | string (max 1000 chars) |
| `neighbourhood` | no | string (max 60 chars) |
| `skills` | no | list of string (min 2 chars, max 40 chars), at most 10 |
| `experienceYears` | no | integer (min 0, max 50) |
| `availableNow` | no | boolean |

Response: **200**

```json
{
  "id": "6b2ed2459f8547a75c09322a",
  "displayName": "Postman Electric 1798230596899",
  "category": "Electrical",
  "city": "Lahore",
  "neighbourhood": "DHA",
  "basePrice": 1000,
  "experienceYears": 5,
  "skills": [
    "wiring"
  ],
  "bio": "Wiring and fittings for homes.",
  "availableNow": true,
  "status": "Info Requested",
  "statusReason": "Please add your skills.",
  "ratingCount": 0,
  "ratingSum": 0,
  "ratingAvg": null,
  "subRatings": {
    "work": null,
    "punct": null,
    "comm": null,
    "value": null
  },
  "createdAt": "2026-12-25T20:29:57.645Z",
  "updatedAt": "2026-12-25T20:29:58.629Z",
  "isDemo": false
}
```

### POST /provider/resubmit
Access: provider (any application status).

Response: **200**

```json
{
  "id": "6b2ed2459f8547a75c09322a",
  "subRatings": {
    "work": null,
    "punct": null,
    "comm": null,
    "value": null
  },
  "displayName": "Postman Electric 1798230596899",
  "category": "Electrical",
  "city": "Lahore",
  "neighbourhood": "DHA",
  "basePrice": 1000,
  "experienceYears": 5,
  "skills": [
    "wiring"
  ],
  "bio": "Wiring and fittings for homes.",
  "availableNow": true,
  "status": "Pending",
  "statusReason": "",
  "ratingCount": 0,
  "ratingSum": 0,
  "ratingAvg": null,
  "createdAt": "2026-12-25T20:29:57.645Z",
  "updatedAt": "2026-12-25T20:29:58.667Z",
  "isDemo": false
}
```

### GET /provider/services
Access: approved provider.

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed2459f8547a75c09322c",
      "name": "Electrical repair",
      "price": 1000,
      "minutes": 60,
      "active": true
    }
  ]
}
```

Example refusal: **403** `PROVIDER_NOT_APPROVED`: Your provider application is not approved yet.

### POST /provider/services
Access: approved provider.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `name` | yes | string (min 3 chars, max 80 chars) |
| `price` | yes | integer (min 200, max 1000000) |
| `minutes` | yes | integer (min 15, max 600) |
| `active` | no | boolean |

Response: **201**

```json
{
  "id": "6b2ed2489f8547a75c093233",
  "name": "Fan repair",
  "price": 800,
  "minutes": 45,
  "active": true
}
```

### PATCH /provider/services/:id
Access: approved provider.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `name` | no | string (min 3 chars, max 80 chars) |
| `price` | no | integer (min 200, max 1000000) |
| `minutes` | no | integer (min 15, max 600) |
| `active` | no | boolean |

Response: **200**

```json
{
  "id": "6b2ed2489f8547a75c093233",
  "name": "Fan repair",
  "price": 900,
  "minutes": 45,
  "active": true
}
```

### DELETE /provider/services/:id
Access: approved provider.

Response: **204**, no content.

### GET /provider/availability
Access: approved provider.

Response: **200**

```json
{
  "days": [
    0
  ],
  "start": "09:00",
  "end": "17:00",
  "maxPerDay": 5,
  "offDates": []
}
```

### PUT /provider/availability
Access: approved provider.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `days` | yes | list of integer (min 0, max 6), at most 7 |
| `start` | yes | one of `09:00`, `11:00`, `13:00`, `15:00`, `17:00` |
| `end` | yes | one of `09:00`, `11:00`, `13:00`, `15:00`, `17:00` |
| `maxPerDay` | yes | integer (min 1, max 5) |
| `offDates` | yes | list of string, at most 200 |

Response: **200**

```json
{
  "days": [
    0
  ],
  "start": "09:00",
  "end": "17:00",
  "maxPerDay": 5,
  "offDates": []
}
```

### GET /provider/calendar
Access: approved provider.

Response: **200**

```json
{
  "days": [
    {
      "date": "2026-12-26",
      "working": true,
      "bookings": []
    }
  ]
}
```

### GET /provider/earnings
Access: approved provider.

Response: **200**

```json
{
  "total": 900,
  "available": 900,
  "pendingPayments": 0,
  "averageBooking": 900,
  "byStatus": {
    "Pending": 0,
    "Confirmed": 0,
    "In Progress": 0,
    "Completed": 2,
    "Cancelled": 1
  }
}
```

### GET /provider/payouts
Access: approved provider.

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `page` | no | integer (min 1, max 10000) |
| `limit` | no | integer (min 1, max 100) |

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed24c9f8547a75c09325e",
      "number": "PO-1002",
      "provider": "6b2ed2459f8547a75c09322a",
      "amount": 900,
      "status": "Requested",
      "createdAt": "2026-12-25T20:30:04.636Z",
      "updatedAt": "2026-12-25T20:30:04.636Z",
      "isDemo": false
    }
  ],
  "total": 1,
  "page": 1,
  "pages": 1
}
```

### POST /provider/payouts
Access: approved provider.

Response: **201**

```json
{
  "id": "6b2ed24c9f8547a75c09325e",
  "number": "PO-1002",
  "provider": "6b2ed2459f8547a75c09322a",
  "amount": 900,
  "status": "Requested",
  "createdAt": "2026-12-25T20:30:04.636Z",
  "updatedAt": "2026-12-25T20:30:04.636Z",
  "isDemo": false
}
```

## Admin

### GET /admin/overview
Access: admin.

Response: **200**

```json
{
  "users": 5,
  "activeProviders": 29,
  "pendingApprovals": 3,
  "bookings": 11,
  "completed": 6,
  "openComplaints": 2,
  "openRefunds": 3,
  "openPayouts": 1,
  "demoVolume": 9000,
  "bookingsByCategory": {
    "AC & HVAC": 5,
    "Appliance Repair": 1,
    "Electrical": 4,
    "Plumbing": 1
  }
}
```

Example refusal: **401** `UNAUTHENTICATED`: Please sign in.

### GET /admin/users
Access: admin.

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `page` | no | integer (min 1, max 10000) |
| `limit` | no | integer (min 1, max 100) |
| `q` | no | string (max 100 chars) |
| `role` | no | one of `customer`, `provider`, `admin` |
| `suspended` | no | boolean (`true` or `false` in a query) |

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed2479f8547a75c093232",
      "name": "Postman Customer",
      "email": "pm.customer.1798230596899@example.com",
      "role": "customer",
      "phone": "0300 0000000",
      "city": "Lahore",
      "suspended": false,
      "createdAt": "2026-12-25T20:29:59.402Z",
      "bookings": 3
    }
  ],
  "total": 1,
  "page": 1,
  "pages": 1
}
```

Example refusal: **403** `FORBIDDEN`: You do not have access to this.

### GET /admin/users/:id
Access: admin.

Response: **200**

```json
{
  "id": "6b2ed2479f8547a75c093232",
  "name": "Postman Customer",
  "email": "pm.customer.1798230596899@example.com",
  "role": "customer",
  "phone": "0300 0000000",
  "city": "Lahore",
  "suspended": false,
  "createdAt": "2026-12-25T20:29:59.402Z",
  "bookings": 3
}
```

### PATCH /admin/users/:id/status
Access: admin.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `suspended` | yes | boolean (`true` or `false` in a query) |

Response: **200**

```json
{
  "id": "6b2ed2479f8547a75c093232",
  "name": "Postman Customer",
  "email": "pm.customer.1798230596899@example.com",
  "role": "customer",
  "phone": "0300 0000000",
  "city": "Lahore",
  "suspended": true,
  "createdAt": "2026-12-25T20:29:59.402Z"
}
```

### GET /admin/providers
Access: admin.

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `page` | no | integer (min 1, max 10000) |
| `limit` | no | integer (min 1, max 100) |
| `q` | no | string (max 100 chars) |
| `status` | no | one of `Pending`, `Approved`, `Rejected`, `Info Requested` |
| `city` | no | a supported city (see `/meta`) |

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed2459f8547a75c09322a",
      "subRatings": {
        "work": null,
        "punct": null,
        "comm": null,
        "value": null
      },
      "displayName": "Postman Electric 1798230596899",
      "category": "Electrical",
      "city": "Lahore",
      "neighbourhood": "DHA",
      "basePrice": 1000,
      "experienceYears": 5,
      "skills": [],
      "bio": "Wiring and fittings for homes.",
      "availableNow": true,
      "status": "Pending",
      "statusReason": "",
      "ratingCount": 0,
      "ratingSum": 0,
      "ratingAvg": null,
      "createdAt": "2026-12-25T20:29:57.645Z",
      "updatedAt": "2026-12-25T20:29:57.645Z",
      "isDemo": false,
      "email": "pm.provider.1798230596899@example.com"
    }
  ],
  "total": 4,
  "page": 1,
  "pages": 1
}
```

### PATCH /admin/providers/:id/status
Access: admin.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `status` | yes | one of `Approved`, `Rejected`, `Info Requested` |
| `reason` | no | string (max 200 chars) |

Response: **200**

```json
{
  "id": "6b2ed2459f8547a75c09322a",
  "status": "Info Requested",
  "statusReason": "Please add your skills."
}
```

### GET /admin/categories
Access: admin.

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed23efb6f834525a92d40",
      "name": "AC & HVAC",
      "icon": "snow",
      "description": "Installation, gas refill and servicing",
      "active": true,
      "builtIn": true,
      "createdAt": "2026-12-25T20:29:50.050Z",
      "updatedAt": "2026-12-25T20:29:50.050Z",
      "isDemo": true
    }
  ]
}
```

### POST /admin/categories
Access: admin.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `name` | yes | string (min 3 chars, max 50 chars) |
| `icon` | no | string |
| `description` | no | string (max 200 chars) |

Response: **201**

```json
{
  "id": "6b2ed24d9f8547a75c093264",
  "name": "Postman 1798230596899",
  "icon": "tools",
  "description": "Custom category",
  "active": true,
  "builtIn": false,
  "createdAt": "2026-12-25T20:30:05.497Z",
  "updatedAt": "2026-12-25T20:30:05.497Z",
  "isDemo": false
}
```

### PATCH /admin/categories/:id
Access: admin.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `name` | no | string (min 3 chars, max 50 chars) |
| `icon` | no | string |
| `description` | no | string (max 200 chars) |
| `active` | no | boolean |

Response: **200**

```json
{
  "id": "6b2ed24d9f8547a75c093264",
  "name": "Postman 1798230596899",
  "icon": "tools",
  "description": "Custom category",
  "active": false,
  "builtIn": false,
  "createdAt": "2026-12-25T20:30:05.497Z",
  "updatedAt": "2026-12-25T20:30:05.522Z",
  "isDemo": false
}
```

### DELETE /admin/categories/:id
Access: admin.

Response: **204**, no content.

### PATCH /admin/refunds/:id
Access: admin.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `decision` | yes | one of `Refunded`, `Rejected` |
| `note` | no | string (max 500 chars) |

Response: **200**

```json
{
  "id": "6b2ed24b9f8547a75c093257",
  "payment": "6b2ed24b9f8547a75c093255",
  "booking": "6b2ed24a9f8547a75c093243",
  "customer": "6b2ed2479f8547a75c093232",
  "reason": "Work was incomplete",
  "status": "Refunded",
  "note": "Approved in testing",
  "createdAt": "2026-12-25T20:30:03.957Z",
  "updatedAt": "2026-12-25T20:30:05.205Z",
  "decidedAt": "2026-12-25T20:30:05.205Z",
  "decidedBy": "6b2ed23efb6f834525a92d4c",
  "isDemo": false
}
```

### GET /admin/payouts
Access: admin.

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `page` | no | integer (min 1, max 10000) |
| `limit` | no | integer (min 1, max 100) |
| `status` | no | one of `Requested`, `Approved`, `Rejected` |

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed24c9f8547a75c09325e",
      "number": "PO-1002",
      "amount": 900,
      "status": "Requested",
      "createdAt": "2026-12-25T20:30:04.636Z",
      "updatedAt": "2026-12-25T20:30:04.636Z",
      "isDemo": false,
      "providerName": "Postman Electric 1798230596899"
    }
  ],
  "total": 1,
  "page": 1,
  "pages": 1
}
```

### PATCH /admin/payouts/:id
Access: admin.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `status` | yes | one of `Approved`, `Rejected` |

Response: **200**

```json
{
  "id": "6b2ed24c9f8547a75c09325e",
  "number": "PO-1002",
  "provider": "6b2ed2459f8547a75c09322a",
  "amount": 900,
  "status": "Approved",
  "createdAt": "2026-12-25T20:30:04.636Z",
  "updatedAt": "2026-12-25T20:30:05.274Z",
  "decidedAt": "2026-12-25T20:30:05.274Z",
  "decidedBy": "6b2ed23efb6f834525a92d4c",
  "isDemo": false
}
```

### PATCH /admin/complaints/:id
Access: admin.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `status` | no | one of `Open`, `Under Review`, `Waiting for Response`, `Resolved`, `Closed` |
| `priority` | no | one of `Low`, `Normal`, `High` |
| `adminNote` | no | string (max 1000 chars) |

Response: **200**

```json
{
  "id": "6b2ed24c9f8547a75c09325b",
  "number": "CMP-1002",
  "customer": "6b2ed2479f8547a75c093232",
  "booking": "6b2ed2499f8547a75c093235",
  "type": "Service quality",
  "description": "The fan is still noisy.",
  "status": "Resolved",
  "priority": "High",
  "adminNote": "Visit arranged",
  "createdAt": "2026-12-25T20:30:04.090Z",
  "updatedAt": "2026-12-25T20:30:05.311Z",
  "isDemo": false
}
```

### GET /admin/reviews
Access: admin.

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `page` | no | integer (min 1, max 10000) |
| `limit` | no | integer (min 1, max 100) |
| `q` | no | string (max 100 chars) |
| `hidden` | no | `true` or `false` in a query, boolean in a body |
| `reported` | no | `true` or `false` |

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed24b9f8547a75c093259",
      "customerName": "Postman Customer",
      "stars": 4,
      "work": 5,
      "punct": 3,
      "comm": 4,
      "value": 4,
      "text": "Good work",
      "createdAt": "2026-12-25T20:30:03.992Z",
      "isDemo": false,
      "hidden": false,
      "reported": true,
      "providerName": "Postman Electric 1798230596899"
    }
  ],
  "total": 1,
  "page": 1,
  "pages": 1
}
```

### PATCH /admin/reviews/:id/visibility
Access: admin.

Body fields:

| Field | Required | Rule |
| --- | --- | --- |
| `hidden` | yes | `true` or `false` in a query, boolean in a body |

Response: **200**

```json
{
  "id": "6b2ed24b9f8547a75c093259",
  "hidden": true
}
```

### GET /admin/reports/bookings
Access: admin.

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `page` | no | integer (min 1, max 10000) |
| `limit` | no | integer (min 1, max 100) |
| `q` | no | string (max 100 chars) |
| `status` | no | one of `Pending`, `Confirmed`, `In Progress`, `Completed`, `Cancelled` |
| `category` | no | string (max 50 chars) |
| `from` | no | date `YYYY-MM-DD` |
| `to` | no | date `YYYY-MM-DD` |

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed24a9f8547a75c093243",
      "number": "FIX-2026-1056",
      "customer": "6b2ed2479f8547a75c093232",
      "provider": "6b2ed2459f8547a75c09322a",
      "service": "6b2ed2489f8547a75c093233",
      "serviceName": "Fan repair",
      "categoryName": "Electrical",
      "providerName": "Postman Electric 1798230596899",
      "customerName": "Postman Customer",
      "price": 900,
      "date": "2026-12-31",
      "slot": "09:00",
      "address": "House 1, DHA Lahore",
      "problem": "Fan not working",
      "method": "Cash",
      "paymentStatus": "Refunded",
      "status": "Completed",
      "createdAt": "2026-12-25T20:30:02.854Z",
      "updatedAt": "2026-12-25T20:30:05.209Z",
      "isDemo": false,
      "reviewed": false,
      "refundStatus": "Refunded"
    }
  ],
  "total": 6,
  "page": 1,
  "pages": 1,
  "value": 7100,
  "completed": 6
}
```

### GET /admin/reports/bookings.csv
Access: admin.

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `page` | no | integer (min 1, max 10000) |
| `limit` | no | integer (min 1, max 100) |
| `q` | no | string (max 100 chars) |
| `status` | no | one of `Pending`, `Confirmed`, `In Progress`, `Completed`, `Cancelled` |
| `category` | no | string (max 50 chars) |
| `from` | no | date `YYYY-MM-DD` |
| `to` | no | date `YYYY-MM-DD` |

Response: **200** `text/csv`

```text
"Ref","Customer","Provider","Service","Date","Time","Amount","Status","Payment"
"FIX-2026-1053","Sara Customer","Ayesha Appliance Repair","Appliance Repair repair","2027-01-01","09:00","900","Pending","Failed"
"FIX-2026-1057","Postman Customer","Postman Electric 1798230596899","Fan repair","2026-12-31","11:00","900","Cancelled","Paid"
```

### GET /admin/contact-messages
Access: admin.

Query fields:

| Field | Required | Rule |
| --- | --- | --- |
| `page` | no | integer (min 1, max 10000) |
| `limit` | no | integer (min 1, max 100) |

Response: **200**

```json
{
  "items": [
    {
      "id": "6b2ed2459f8547a75c093226",
      "reference": "SUP-1002",
      "name": "Postman Visitor",
      "email": "visitor@example.com",
      "message": "Testing the contact form.",
      "createdAt": "2026-12-25T20:29:57.145Z",
      "updatedAt": "2026-12-25T20:29:57.145Z",
      "isDemo": false
    }
  ],
  "total": 2,
  "page": 1,
  "pages": 1
}
```

