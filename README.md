# Box Office

Box Office is a React and Tailwind app for finding upcoming events, booking tickets, and cancelling bookings. Administrators can create and edit events, add seats, and delete events with no booking history. FastAPI serves the REST API and SQLite persists accounts, sessions, events, and bookings.

## Run locally

Use Python 3.11 or later with SQLite 3.35 or later, and Node.js 20 or later.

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
npm install
npm run dev
```

Open <http://localhost:5173>. Sign in as the administrator and create an event with a future start time. Then sign out, register a customer, and book the event. Use **My Bookings** to cancel it. Vite proxies `/api` to port 8000 during development and preview.

## Booking rules

- Each event code is unique. Prices are stored in integer paise, and the booking records the price at purchase.
- Booking and cancellation each run inside a SQLite write transaction. The inventory update and booking change commit together.
- Sign-in returns an opaque bearer token valid for one hour. The database stores the token digest and a salted scrypt password hash.
- Event times are stored in UTC and displayed in the browser's local timezone. Events with booking history are kept to preserve the associated records.

## Screenshots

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

## Deploy on Render

Create a Docker Web Service from the repository root. Use `/healthz` as the health check and set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the service environment to initialize the administrator on first startup. Use a fresh password for the deployed admin and keep it out of Git.

The Docker image serves React and the API on the same origin. For persistent SQLite data, attach a Render disk at `/app/data` and run one service instance. A free Render service is suitable for a disposable demo. Its local SQLite data can reset when the service restarts or redeploys.
