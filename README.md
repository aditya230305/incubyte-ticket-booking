# Box Office

Box Office is a Next.js App Router, TypeScript, and Tailwind app for finding upcoming events, booking tickets, and cancelling bookings. Administrators can create and edit events, add seats, and delete events with no booking history. FastAPI serves the REST API and SQLite persists accounts, sessions, events, and bookings.

## Run locally

Use Python 3.11 or later with SQLite 3.35 or later, and Node.js 22 or later.

### Backend

From the repository root:

```sh
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
export ADMIN_EMAIL=admin@example.com
export ADMIN_PASSWORD='local-demo-password'
python -m uvicorn tickets.api:from_environment --factory --port 8000
```

The admin account is created on first startup if the email does not already exist. Choose a password for your local environment. The SQLite file defaults to `backend/tickets.sqlite3` when launched from `backend`. Set `DATABASE_PATH` to override it. The API explorer is available at <http://localhost:8000/docs>.

### Frontend

In another terminal, from the repository root:

```sh
cd frontend
npm ci
npm run dev
```

Open <http://localhost:3000>. The homepage and Explore show the public upcoming catalog. An account is required to book tickets. Sign in as the administrator and open **Manage** to create a live event. Use a customer account to book it and **My Tickets** to cancel it. Next.js proxies `/api` to port 8000. Set `TICKET_API_URL` before starting development or building to target a different API.

## Booking rules

- Each event code is unique. Prices are stored in integer paise, and the booking records the price at purchase.
- Booking and cancellation each run inside a SQLite write transaction. The inventory update and booking change commit together.
- Sign-in returns an opaque bearer token valid for one hour. The database stores the token digest and a salted scrypt password hash.
- Event times are stored in UTC and displayed in India Standard Time on the public event screens. Events with booking history are kept to preserve the associated records.

## Frontend guide

| Route | Screen |
| --- | --- |
| `/` | Editorial landing, featured slides, categories, and discovery counts |
| `/explore` | Event search, category and date filters, and date or popularity sorting |
| `/events/[id]` | Details, venue link, availability, and reservation |
| `/book/[id]` | Ticket quantity, attendee form, mock payment review, and confirmation |
| `/tickets` | Upcoming tickets, past or cancelled bookings, and saved events |
| `/account`, `/admin` | Registration, sign-in, and live event management |

The shared palette lives in `frontend/app/globals.css` and is exposed to Tailwind in `frontend/tailwind.config.js`. The display and body faces are Bebas Neue and DM Sans. Placeholder photos are replaceable files in `frontend/public/placeholders`. Demo event copy and lineup are defined in `frontend/data/events.ts`. The existing FastAPI adapter is `frontend/lib/api.ts`. Live events use the API's real availability and confirmed ticket totals.

Checkout does not collect card details or charge money. Attendee fields validate the client-side flow and are not sent to the current reservation API. For real payments, add a server-side order/payment endpoint and confirm the reservation only after validating the payment provider's result. Demo bookings and saved events are stored in the browser. Live bookings and cancellations use FastAPI.

## Original assessment screenshots

### Upcoming events and admin controls

![Upcoming events and admin controls](docs/screenshots/events.jpg)

### Confirmed booking

![Confirmed booking and cancellation control](docs/screenshots/bookings.jpg)

## Tests

Activate the backend virtual environment and run from `backend`:

```sh
python -m unittest discover -s tests -v
```

The tests use temporary SQLite files and start a local API server on an ephemeral port. See the [test report](docs/test-report.md).

## My AI Usage

GitHub Copilot reviewed the SQLite booking and cancellation design and suggested checking persisted inventory and booking state after concurrent requests. The tests use a barrier and separate database connections. The implementation uses a write transaction and conditional updates.

Copilot also reviewed the booking screens. The UI disables the action currently being submitted, refreshes event availability and booking history after successful changes or conflicts, and keeps the previous results visible while refreshing. The advice helped identify concurrency and stale availability cases to check early.

[GitHub Copilot chat export](prompts/copilot-chat.json)

ChatGPT helped design and implement the Next.js frontend refresh from my visual references. Its work included translating the concert-inspired direction into the Box Office design system, building the responsive landing, discovery, event detail, checkout, and ticket screens, and connecting the updated interface to the existing FastAPI booking workflows.

## Deploy on Render

Create a Docker Web Service from the repository root. Use `/healthz` as the health check and set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the service environment to initialize the administrator on first startup. Use a fresh password for the deployed admin and keep it out of Git.

The Docker image runs the standalone Next.js server and FastAPI together. The public Next.js server proxies API requests to FastAPI on the loopback interface. For persistent SQLite data, attach a Render disk at `/app/data` and run one service instance. A free Render service is suitable for a disposable demo. Its local SQLite data can reset when the service restarts or redeploys.

The Docker image loads the 18 public sample events when the catalog is empty. Set `SEED_DEMO_CATALOG=0` to disable this. The sample data does not recreate accounts or bookings after a database reset.
