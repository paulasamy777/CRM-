# API contract

What the CRM expects from the staff API. The source of truth is the code: `src/lib/api/http.ts` for the calls and `src/lib/api/schemas/` for the shapes. `src/lib/api/contract.test.ts` checks that the mock answers in these shapes, so the mock is a working example of every response.

## Rules for every call

- Base path: `/api/admin`, on the same host as the CRM. The session is an HttpOnly cookie.
- Every write sends `X-CSRF-Token`, read from the `tripit_csrf` cookie.
- Calls that move money, and bulk sends, carry an `Idempotency-Key`. The same key must never act twice.
- Money is an integer number of piastres. Days are `YYYY-MM-DD` on the Cairo calendar. Times are ISO 8601 with an offset.
- A record that people edit has a `version`. A save sends the version it started from. Answer `409` when it is old.
- Errors: `{ "error": { "code", "message", "fields" } }`. `message` is shown to staff as it is. Use `401` for no session, `403` for no permission, `404`, `409`, `422` for invalid input and `429` with `Retry-After`.
- Check the permission and the scope of the role on every call (RBAC-01). Hiding a button is not enough.
- `cardFee` and the charged total are left out of the answer for people without `finance.view`. They are never sent as null or zero.

## Lists

- Query: `q`, `view`, `sort` (`-` in front for descending), `page` (from 1), `pageSize`, `from`, `to` (both included, Cairo days), and one repeated parameter for each filter: `?school=a&school=b`.
- Answer: `{ rows, rowCount, viewCounts?, totals? }`. `totals` cover the whole filtered list, not one page.
- `q` finds a phone written as `01…` and as `+20…`.

## Calls

### Session

| Method | Path | Answer | Notes |
|---|---|---|---|
| POST | `/auth/login` | `nothing` |  |
| POST | `/auth/set-password` | `nothing` | From the link in an invitation. It works once. |
| POST | `/auth/sign-out` | `nothing` |  |
| GET | `/me` | `staffSessionSchema` |  |
| PATCH | `/me/preferences` | `preferencesSchema` |  |
| GET | `/nav-counts` | `navCountsSchema` |  |

### Overview

| Method | Path | Answer | Notes |
|---|---|---|---|
| GET | `/tasks` | `tasksSchema` | List or date query. Tasks never follow the date filter, so waiting work is never hidden (design 8.2). |
| POST | `/tasks/{id}/complete` | `nothing` |  |
| GET | `/overview` | `overviewSchema` | List or date query. |

### Reminders

| Method | Path | Answer | Notes |
|---|---|---|---|
| POST | `/reminders/preview` | `reminderPreviewSchema` |  |
| POST | `/reminders` | `bulkResultSchema` | Idempotency-Key. |

### Saved views

| Method | Path | Answer | Notes |
|---|---|---|---|
| GET | `/saved-views` | `savedViewsSchema` | List or date query. |
| POST | `/saved-views` | `savedViewSchema` |  |
| PATCH | `/saved-views/{id}` | `savedViewSchema` |  |
| DELETE | `/saved-views/{id}` | `nothing` |  |

### Reports

| Method | Path | Answer | Notes |
|---|---|---|---|
| GET | `/reports/{kind}` | `reportSchema` | List or date query. |

### Exports

| Method | Path | Answer | Notes |
|---|---|---|---|
| POST | `/exports/{kind}` | `exportSchema` |  |
| GET | `/exports/{kind}` | `exportSchema` | List or date query. |

### Requests

| Method | Path | Answer | Notes |
|---|---|---|---|
| GET | `/requests` | `requestPageSchema` | List or date query. |
| GET | `/requests/options` | `requestOptionsSchema` |  |
| GET | `/requests/next` | `z.object({ id: z.string().nullable() })` | The new request with the closest reply deadline (DSH-31). |
| GET | `/requests/{id}` | `requestDetailSchema` |  |
| POST | `/requests` | `z.object({ id: z.string() })` |  |
| POST | `/requests/{id}/stage` | `requestDetailSchema` |  |
| PUT | `/requests/{id}/owner` | `requestDetailSchema` |  |
| PUT | `/requests/{id}/quote` | `requestDetailSchema` |  |
| POST | `/requests/{id}/quote/send` | `requestDetailSchema` |  |
| POST | `/requests/{id}/convert` | `z.object({ tripId: z.string() })` |  |

### Bookings

| Method | Path | Answer | Notes |
|---|---|---|---|
| GET | `/bookings` | `bookingPageSchema` | List or date query. |
| PATCH | `/bookings/{id}` | `nothing` |  |
| GET | `/bookings/{id}` | `bookingDetailSchema` |  |
| PATCH | `/bookings/{id}` | `bookingDetailSchema` |  |
| POST | `/bookings/{id}/notes` | `bookingDetailSchema` |  |
| POST | `/bookings/{id}/hold` | `bookingDetailSchema` |  |
| POST | `/bookings/bulk` | `bulkResultSchema` |  |
| GET | `/bookings/options` | `bookingOptionsSchema` |  |

### Documents

| Method | Path | Answer | Notes |
|---|---|---|---|
| GET | `/documents` | `documentPageSchema` | List or date query. |
| GET | `/documents/queue` | `z.object({ ids: z.array(z.string()) })` | Every waiting upload, oldest first, for the one-by-one review. |
| GET | `/documents/{id}` | `documentDetailSchema` |  |
| POST | `/documents/{id}/approve` | `documentDetailSchema` |  |
| POST | `/documents/{id}/reject` | `documentDetailSchema` | The family gets the reason on WhatsApp and retakes only these sides (DSH-63, WEB-93). |
| POST | `/documents/bulk` | `bulkResultSchema` |  |

### Payments

| Method | Path | Answer | Notes |
|---|---|---|---|
| GET | `/installments` | `installmentPageSchema` | List or date query. |
| GET | `/payments/counts` | `paymentCountsSchema` |  |
| GET | `/receipts` | `receiptPageSchema` | List or date query. |
| POST | `/receipts/{id}/accept` | `nothing` | Idempotency-Key. Records the InstaPay payment for the expected amount. |
| POST | `/receipts/{id}/reject` | `nothing` |  |
| GET | `/payment-issues` | `issuePageSchema` | List or date query. |
| POST | `/payment-issues/{id}/resolve` | `nothing` |  |
| POST | `/bookings/{bookingId}/payments` | `bookingDetailSchema` | Idempotency-Key. Always for the next unpaid installment, because they are paid in order (PAY-04). |
| POST | `/bookings/{bookingId}/installments/{installmentId}/waive` | `bookingDetailSchema` | Idempotency-Key. |

### Trips

| Method | Path | Answer | Notes |
|---|---|---|---|
| GET | `/trips` | `tripPageSchema` | List or date query. |
| GET | `/trips/options` | `tripOptionsSchema` |  |
| POST | `/trips` | `z.object({ id: z.string() })` |  |
| GET | `/trips/{id}` | `tripDetailSchema` |  |
| PATCH | `/trips/{id}/{section}` | `tripDetailSchema` | Each section saves on its own, with only the fields that changed. |
| POST | `/trips/{id}/{action}` | `tripDetailSchema` |  |
| POST | `/trips/{id}/photos` | `photoSchema` | Stores the file. Saving the section puts it on the trip. |
| POST | `/trips/{id}/school-terms` | `tripDetailSchema` | New terms are a new version. Slips that are already signed keep the old one. |
| GET | `/trips/{id}/terms/{kind}` | `z.object({ url: z.string() })` |  |
| GET | `/trips/{id}/pairs` | `tripPairsSchema` |  |

### Logistics

| Method | Path | Answer | Notes |
|---|---|---|---|
| GET | `/trips/{tripId}/{kind}` | `boardSchema` |  |
| POST | `/trips/{tripId}/{kind}` | `boardSchema` |  |
| PATCH | `/trips/{tripId}/{kind}/{unitId}` | `boardSchema` |  |
| DELETE | `/trips/{tripId}/{kind}/{unitId}` | `boardSchema` | Everyone in it goes back to the list of people without a place. |
| PUT | `/trips/{tripId}/{kind}/assignments` | `boardSchema` | Refused when it breaks the capacity. The server picks bus seats unless one is named. |

### Directory

| Method | Path | Answer | Notes |
|---|---|---|---|
| GET | `/schools` | `schoolPageSchema` | List or date query. |
| GET | `/schools/{id}` | `schoolDetailSchema` |  |
| POST | `/schools` | `z.object({ id: z.string() })` |  |
| PATCH | `/schools/{id}` | `schoolDetailSchema` |  |
| GET | `/families` | `familyPageSchema` | List or date query. Finds a phone written as 01… and as +20…. |
| GET | `/families/{id}` | `familyDetailSchema` |  |
| PATCH | `/families/{id}` | `familyDetailSchema` |  |

### Settings

| Method | Path | Answer | Notes |
|---|---|---|---|
| GET | `/settings` | `settingsSchema` |  |
| PATCH | `/settings` | `settingsSchema` |  |
| GET | `/settings/templates` | `z.array(templateSchema)` |  |
| PATCH | `/settings/templates/{id}` | `templateSchema` | Refused when the text uses a field this message does not have. |
| GET | `/settings/estimate-rules` | `estimatesSchema` |  |
| POST | `/settings/estimate-rules` | `estimateRuleSchema` |  |
| PATCH | `/settings/estimate-rules/{id}` | `estimateRuleSchema` |  |
| PUT | `/settings/estimate-adjustments` | `estimatesSchema` |  |

### Team

| Method | Path | Answer | Notes |
|---|---|---|---|
| GET | `/team` | `teamSchema` |  |
| POST | `/team` | `memberSchema` | Sends an email with a link to set a password. |
| PATCH | `/team/{id}` | `memberSchema` |  |
| PUT | `/team/{id}/access` | `memberSchema` | Refused for yourself and for the last Admin. Turning access off also ends their sessions. |
| POST | `/team/{id}/invite` | `nothing` |  |

### Roles

| Method | Path | Answer | Notes |
|---|---|---|---|
| GET | `/roles` | `z.array(roleSchema)` |  |
| POST | `/roles` | `roleSchema` |  |
| PATCH | `/roles/{id}` | `roleSchema` |  |
| DELETE | `/roles/{id}` | `nothing` |  |

### Audit

| Method | Path | Answer | Notes |
|---|---|---|---|
| GET | `/audit` | `auditPageSchema` | List or date query. |
| GET | `/audit/people` | `z.array(z.string())` |  |

### Content

| Method | Path | Answer | Notes |
|---|---|---|---|
| GET | `/content` | `contentSchema` |  |
| PATCH | `/content` | `contentSchema` | Each section is saved whole, so an order change is one call. |
| POST | `/content/photos` | `photoSchema` |  |

### Cancellations

| Method | Path | Answer | Notes |
|---|---|---|---|
| GET | `/cancellations` | `cancellationPageSchema` | List or date query. |
| GET | `/cancellations/{id}` | `cancellationDetailSchema` |  |
| POST | `/cancellations` | `z.object({ id: z.string() })` | Staff open a request for a family that called. Nothing is cancelled until the refund is decided. |
| POST | `/cancellations/{id}/decline` | `cancellationDetailSchema` |  |
| POST | `/refunds` | `cancellationDetailSchema` | Idempotency-Key. |
| GET | `/search` | `searchSchema` | List or date query. |

### Trip-day app (SRS 6.4)

Needs `field.use`. A role with the scope "assigned" gets a 404 for trips of other managers.

| Method | Path | Answer | Notes |
| --- | --- | --- | --- |
| GET | `/field/trips` | `fieldTripSchema[]` | Published trips that are on, come next, or ended up to 3 days ago. |
| GET | `/field/trips/{id}/roster` | `rosterSchema` | Everything for a day without signal, with the latest scan of everyone at every stop. |
| POST | `/field/trips/{id}/scans` | `scanResultSchema` | A batch of up to 1000. Each scan has an id made on the phone. `present: false` takes someone off again. |
| GET | `/field/trips/{id}/sheet` | PDF | The trip sheet itself, not a link, so the phone can keep it. |
| GET, POST | `/field/trips/{id}/arrivals` | `arrivalSchema[]` | One WhatsApp for each family. The id is made on the phone, so a retry sends nothing twice. |
| GET, POST | `/field/trips/{id}/album` | `albumPhotoSchema[]` | A form with `id`, `file`, `blurred` (a copy under 8 KB) and `bookingIds` of everyone who can be recognised. |
| PATCH, DELETE | `/field/trips/{id}/album/{photoId}` | `albumPhotoSchema[]` |  |

The website reads `GET /me/trips/{id}/moments` (`updates`, `photos`, `photoConsent`) and saves `PUT /me/trips/{id}/photo-consent`. A photo with `consent: false` is the small copy, never the real one.

## Website API

Base path `/api/v1`, for the public website only (CORS). The family sends `Authorization: Bearer <token>`. The shapes are the types in `src/types` of the website repository, and its `contract.test.ts` checks them. Money, days, times and errors follow the rules above.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/site` | Contact, online flag, FAQ, stats, partner schools, gallery and films. |
| GET | `/trips`, `/trips/{slug}` | `?school=CODE` adds the trips of that school. |
| POST | `/trips/resolve-code` | 404 `invalid_code`. |
| GET | `/plan-requests/estimate-rules` | What the live price of Plan a Trip is worked out from. |
| POST | `/plan-requests` | Idempotency-Key. Makes a request in the CRM and emails the addresses in Settings. |
| GET, POST | `/quotes/{key}` | The school reads, approves or asks for changes. |
| POST | `/auth/signup`, `/auth/login`, `/auth/sign-out` | 429 after too many tries. |
| POST | `/auth/password/forgot`, `/reset`, `/setup/code`, `/setup` | A 6-digit code by email, or by WhatsApp for accounts with a phone only. |
| GET, PATCH | `/me` | A new email has to be confirmed again. |
| POST | `/me/password`, `/me/email/code`, `/me/email/confirm` | A new password signs out every other session. |
| POST | `/bookings` | 409 `duplicate_student`, `sold_out` or `booking_closed`. Holds the seats. |
| POST | `/bookings/{id}/slip` | The signature of the booker, and the guardian when the trip needs one. |
| GET, POST | `/sign/{token}`, `/sign/{token}/code` | The guardian. A second signature changes nothing. |
| GET | `/bookings/{id}/review` | What is due now. |
| POST | `/bookings/{id}/pay` | `settle: next or balance`, Idempotency-Key. Answers `redirectUrl` of Paymob. |
| GET | `/payments/{id}/status` | Only a signed callback, or asking Paymob from the server, makes it `paid` (PAY-09). |
| POST | `/payments/{id}/receipt` | A photo of an InstaPay transfer for staff to check. |
| GET | `/me/trips`, `/me/trips/{id}` | The id of a booking, of a checkout, or a TP code. A coordinator sees the bookings of their school with `canManage: false`. |
| GET | `/me/trips/{id}/receipt` | A link to the PDF that works for 5 minutes. |
| GET, PUT | `/me/trips/{id}/moments`, `/photo-consent` | News and album of the trip (see Trip-day app). |
| POST | `/me/trips/{id}/cancel-request` | Records it. Staff decide the refund. |
| POST | `/bookings/{id}/documents`, `/room-pick` | A side of an ID or passport, and the friend for the room. |

`POST /api/paymob/callback` takes what the shared route of Ticket Tribe forwards (PAY-10). It checks the signature, and the same transaction counts once. `GET` on the same address sends the family back to the website and never marks anything paid.

## Decided while building

- **Estimate**: the website uses the model of the CRM: one base price for a destination, length and group size, plus percentages, shown as a range.
- **Held bookings**: travellers of one checkout are one booking with one payment. After the first payment each has a booking, a pass and a code of their own.
- **Discounts** come off the last installments, and add-ons are paid with the first one. When the sibling and pay-in-full discounts do not add up, the family gets the better one.
- **Late payment**: money that arrives after the hold ran out confirms the booking when a seat is free. If not, it becomes a payment issue.
- **Paymob refund with no answer** is never sent a second time by itself. Staff see it and decide.
- **School code**: a trip keeps its own code. Changing the code of a school does not change trips that already exist.
- **Coordinators** are the emails on the page of a school. The person needs a website account with that email, confirmed. They see who goes and what is missing, never an ID number or health.
- **Extras of Plan a Trip** are in Settings, Estimate rules. A request keeps the names of the extras it asked for.
- **Terms**: the PDFs are at `GET /trips/{slug}/terms/{agency or school}` for families, and in Settings, Documents for the TripIt ones.
- **Forgotten staff password**: `POST /auth/forgot-password` gives the same answer for every address. The link works once, for an hour.
- **Photo consent** is off until the family turns it on in My trips.
- **Refunds by hand**: money paid by InstaPay or cash is refunded outside the system and only recorded here.
- **New price or plan**: it counts for new bookings only. The difference goes to the last fixed installment.
- **Family email**: only the family can change it, because they sign in with it.
- **Trip manager**: a trip has one manager. Giving it to someone on the Team page takes it from the other person.
- **Turning off access** ends the open sessions of that person.
- **Girls and boys in one room**: a warning, not a block.
- **ID and slip ZIP** needs `documents.review` and `exports.run`, holds a manifest, and is written to the audit log.
- **Shorter document retention** deletes photos of older trips sooner, and cannot be undone.

## Still open

- The card fee is 2.75% and EGP 3 until the owner gives the rate of the Paymob contract (`CARD_FEE_PERCENT`, `CARD_FEE_FIXED`).
- WhatsApp only delivers messages that a business starts when Meta approved the text as a template. Until then they can fail with an error on the booking.
- Nothing reads the text of an ID photo, so staff check every ID by hand and "Approve matching" finds none.
- Wallet passes, Suppliers and the For schools page wait for the owner (SRS, open points).

[docs/deploy.md](deploy.md) says how to put it on a server.
