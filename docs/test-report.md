# Assessment verification

Nine automated tests passed on Python 3.13 with a file-backed SQLite database. The API tests launch Uvicorn on a temporary port. The Vite production build also passed.

| Area | Verified behavior |
| --- | --- |
| Accounts and roles | Registration and login, duplicate email, malformed email, short and incorrect passwords, ignoring a supplied admin role, missing or invalid tokens, and customer restrictions on admin mutations. |
| Event management | Create, update, add seats, delete an unbooked event, handle a missing event, reject duplicate codes on create and edit, and preserve booking history when deletion is attempted. |
| Event discovery | Only upcoming events, case-insensitive name, venue and category filters, date and price ranges, matching multiple filters, and rejection of an inverted price range. |
| Input validation | Reject negative seats and prices, zero seat additions, fractional-cent prices, blank event codes, and event times without a timezone. |
| Booking | Reject Boolean ticket quantities, requests above availability, sold-out events, past events, and totals outside SQLite's integer range. Preserve the original price after event edits. |
| Cancellation | Restrict cancellation to the booking owner before the event starts. Reject missing and already-cancelled bookings. Restore seats exactly once. |
| Transactions | Two booking requests compete for the last seat and two cancellation requests target one booking. Verify persisted state after both races. Forced database write failures roll back both booking creation and cancellation changes. |
| Browser | Chrome loaded the React UI through Vite, signed in as the demo administrator, displayed upcoming events, booked a ticket, showed it in My Bookings, cancelled it, and showed the restored seat count. |

The frontend build used local copies of the declared dependency versions. A clean npm registry install and deployment were outside this verification run.
