import hashlib
import hmac
import os
import secrets
import sqlite3
import time
from contextlib import closing, contextmanager
from datetime import timezone
from decimal import Decimal
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Response
from fastapi.security import HTTPBearer
from fastapi.staticfiles import StaticFiles
from pydantic import AwareDatetime, BaseModel, Field, StringConstraints

from tickets.demo_catalog import demo_rows
from tickets.inventory import BookingConflict, BookingNotFound, book, cancel, utc_timestamp

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'customer'
);
CREATE TABLE IF NOT EXISTS sessions (
    digest TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
    expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
    venue TEXT NOT NULL, category TEXT NOT NULL, starts_at TEXT NOT NULL,
    price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
    seats_available INTEGER NOT NULL CHECK (seats_available >= 0)
);
CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES events(id),
    user_id INTEGER NOT NULL REFERENCES users(id), tickets INTEGER NOT NULL CHECK (tickets > 0),
    total_cents INTEGER NOT NULL, booked_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled'))
);
CREATE INDEX IF NOT EXISTS events_time ON events(starts_at);
CREATE INDEX IF NOT EXISTS bookings_user ON bookings(user_id);
CREATE INDEX IF NOT EXISTS bookings_event_status ON bookings(event_id, status);
"""

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
Price = Annotated[Decimal, Field(ge=0, max_digits=10, decimal_places=2)]
Token = HTTPBearer(auto_error=False)


class Credentials(BaseModel):
    email: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True,
                                           max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]
    password: Annotated[str, Field(min_length=8, max_length=128)]


class Event(BaseModel):
    code: Text
    name: Text
    venue: Text
    category: Text
    starts_at: AwareDatetime
    ticket_price: Price
    seats_available: Annotated[int, Field(strict=True, ge=0, le=1_000_000_000)]

    def values(self):
        return (self.code, self.name, self.venue, self.category, stamp(self.starts_at),
                int(self.ticket_price * 100), self.seats_available)


class Tickets(BaseModel):
    tickets: Annotated[int, Field(strict=True, gt=0, le=1_000_000_000)]


class Seats(BaseModel):
    seats: Annotated[int, Field(strict=True, gt=0, le=1_000_000_000)]


def stamp(value):
    return value.astimezone(timezone.utc).isoformat(timespec="microseconds")


def password_digest(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=2**15, r=8, p=3, maxmem=64 * 1024**2)


def encode_password(password):
    salt = secrets.token_bytes(16)
    return f"{salt.hex()}:{password_digest(password, salt).hex()}"


def token_digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def price_response(row, cents, field):
    if row is None:
        raise HTTPException(404, "Record not found.")
    result = dict(row)
    result[field] = format(Decimal(result.pop(cents)) / 100, ".2f")
    return result


def create_app(path: Path, admin: Credentials | None = None, *, seed_demo: bool = False):
    app = FastAPI(title="Event Ticket Booking")

    @contextmanager
    def database():
        with closing(sqlite3.connect(path, timeout=10)) as db, db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys = ON")
            yield db

    with database() as db:
        db.executescript(SCHEMA)
        if seed_demo:
            db.execute("BEGIN IMMEDIATE")
            if not db.execute("SELECT 1 FROM events LIMIT 1").fetchone():
                db.executemany(
                    """INSERT INTO events
                       (code, name, venue, category, starts_at, price_cents, seats_available)
                       VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    demo_rows(),
                )
        if admin:
            db.execute(
                """INSERT INTO users (email, password, role) VALUES (?, ?, 'admin')
                   ON CONFLICT (email) DO NOTHING""",
                (admin.email, encode_password(admin.password)),
            )

    def current_user(auth=Depends(Token)):
        if auth:
            with database() as db:
                user = db.execute(
                    """SELECT users.id, users.role FROM sessions
                       JOIN users ON users.id = sessions.user_id
                       WHERE digest = ? AND expires_at > ?""",
                    (token_digest(auth.credentials), int(time.time())),
                ).fetchone()
            if user:
                return user
        raise HTTPException(401, "Sign in to continue.", headers={"WWW-Authenticate": "Bearer"})

    def require_admin(user=Depends(current_user)):
        if user["role"] != "admin":
            raise HTTPException(403, "Administrator access is required.")

    signed_in = [Depends(current_user)]
    admin_only = [Depends(require_admin)]

    @app.get("/healthz", include_in_schema=False)
    def health():
        return {"status": "ok"}

    @app.post("/api/auth/register", status_code=201)
    def register(credentials: Credentials):
        with database() as db:
            row = db.execute(
                """INSERT INTO users (email, password) VALUES (?, ?)
                   ON CONFLICT (email) DO NOTHING RETURNING id, email, role""",
                (credentials.email, encode_password(credentials.password)),
            ).fetchone()
            if row is None:
                raise HTTPException(409, "This email is already registered.")
            return dict(row)

    @app.post("/api/auth/login")
    def login(credentials: Credentials, response: Response):
        with database() as db:
            user = db.execute("SELECT * FROM users WHERE email = ?", (credentials.email,)).fetchone()
            salt, expected = user["password"].split(":") if user else ("00" * 16, "00" * 64)
            digest = password_digest(credentials.password, bytes.fromhex(salt))
            if not hmac.compare_digest(digest, bytes.fromhex(expected)) or user is None:
                raise HTTPException(401, "Invalid email or password.")
            token = secrets.token_urlsafe(32)
            now = int(time.time())
            db.execute("DELETE FROM sessions WHERE expires_at <= ?", (now,))
            db.execute("INSERT INTO sessions VALUES (?, ?, ?)", (token_digest(token), user["id"], now + 3600))
        response.headers["Cache-Control"] = "no-store"
        return {"access_token": token, "token_type": "bearer", "role": user["role"]}

    @app.get("/api/events", dependencies=signed_in)
    @app.get("/api/events/search", dependencies=signed_in)
    def list_events(name: str = "", venue: str = "", category: str = "",
                    date_from: AwareDatetime | None = None, date_to: AwareDatetime | None = None,
                    min_price: Price | None = None, max_price: Price | None = None):
        if date_from and date_to and date_from > date_to:
            raise HTTPException(422, "Enter a valid date range.")
        if min_price is not None and max_price is not None and min_price > max_price:
            raise HTTPException(422, "Enter a valid price range.")
        clauses = ["starts_at > ?", "instr(lower(name), lower(?)) > 0",
                   "instr(lower(venue), lower(?)) > 0", "instr(lower(category), lower(?)) > 0"]
        params = [utc_timestamp(), name, venue, category]
        for clause, value in (
            ("starts_at >= ?", stamp(date_from) if date_from else None),
            ("starts_at <= ?", stamp(date_to) if date_to else None),
            ("price_cents >= ?", int(min_price * 100) if min_price is not None else None),
            ("price_cents <= ?", int(max_price * 100) if max_price is not None else None),
        ):
            if value is not None:
                clauses.append(clause)
                params.append(value)
        where = " AND ".join(clauses)
        with database() as db:
            rows = db.execute(
                f"""SELECT events.*, COALESCE((
                    SELECT SUM(tickets) FROM bookings
                    WHERE event_id = events.id AND status = 'confirmed'
                ), 0) AS joined
                FROM events WHERE {where} ORDER BY starts_at, id""",
                params,
            )
            return [price_response(row, "price_cents", "ticket_price") for row in rows]

    @app.get("/api/catalog")
    def public_catalog():
        fields = ("id", "name", "category", "venue", "starts_at", "ticket_price",
                  "seats_available", "joined")
        return [{field: event[field] for field in fields} for event in list_events()]

    @app.post("/api/events", status_code=201, dependencies=admin_only)
    def create_event(event: Event):
        with database() as db:
            row = db.execute(
                """INSERT INTO events (code, name, venue, category, starts_at, price_cents, seats_available)
                   VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (code) DO NOTHING RETURNING *""",
                event.values(),
            ).fetchone()
            if row is None:
                raise HTTPException(409, f"Event code {event.code} already exists.")
            return price_response(row, "price_cents", "ticket_price")

    @app.put("/api/events/{event_id}", dependencies=admin_only)
    def update_event(event_id: int, event: Event):
        try:
            with database() as db:
                row = db.execute(
                    """UPDATE events SET code=?, name=?, venue=?, category=?, starts_at=?,
                       price_cents=?, seats_available=? WHERE id=? RETURNING *""",
                    (*event.values(), event_id),
                ).fetchone()
                return price_response(row, "price_cents", "ticket_price")
        except sqlite3.IntegrityError as error:
            if error.sqlite_errorcode != sqlite3.SQLITE_CONSTRAINT_UNIQUE:
                raise
            raise HTTPException(409, f"Event code {event.code} already exists.") from error

    @app.delete("/api/events/{event_id}", status_code=204, dependencies=admin_only)
    def delete_event(event_id: int):
        try:
            with database() as db:
                result = db.execute("DELETE FROM events WHERE id = ?", (event_id,))
                if result.rowcount == 0:
                    raise HTTPException(404, "Event not found.")
        except sqlite3.IntegrityError as error:
            if error.sqlite_errorcode != sqlite3.SQLITE_CONSTRAINT_FOREIGNKEY:
                raise
            raise HTTPException(409, "Events with booking history cannot be deleted.") from error
        return Response(status_code=204)

    @app.post("/api/events/{event_id}/add-seats", dependencies=admin_only)
    def add_seats(event_id: int, seats: Seats):
        with database() as db:
            row = db.execute(
                "UPDATE events SET seats_available=seats_available+? WHERE id=? RETURNING *",
                (seats.seats, event_id),
            ).fetchone()
            return price_response(row, "price_cents", "ticket_price")

    def get_booking(booking_id):
        with database() as db:
            row = db.execute("SELECT * FROM bookings WHERE id = ?", (booking_id,)).fetchone()
            return price_response(row, "total_cents", "total_price")

    @app.post("/api/events/{event_id}/book", status_code=201)
    def book_event(event_id: int, request: Tickets, user=Depends(current_user)):
        try:
            booking_id = book(path, event_id=event_id, user_id=user["id"], tickets=request.tickets)
        except BookingNotFound as error:
            raise HTTPException(404, str(error)) from error
        except BookingConflict as error:
            raise HTTPException(409, str(error)) from error
        return get_booking(booking_id)

    @app.get("/api/bookings/me")
    def list_bookings(user=Depends(current_user)):
        with database() as db:
            rows = db.execute(
                """SELECT bookings.*, events.name, events.venue, events.starts_at
                   FROM bookings JOIN events ON events.id = bookings.event_id
                   WHERE user_id = ? ORDER BY booked_at DESC, bookings.id DESC""", (user["id"],),
            )
            return [price_response(row, "total_cents", "total_price") for row in rows]

    @app.post("/api/bookings/{booking_id}/cancel")
    def cancel_booking(booking_id: int, user=Depends(current_user)):
        try:
            cancel(path, booking_id=booking_id, user_id=user["id"])
        except BookingNotFound as error:
            raise HTTPException(404, str(error)) from error
        except PermissionError as error:
            raise HTTPException(403, str(error)) from error
        except BookingConflict as error:
            raise HTTPException(409, str(error)) from error
        return get_booking(booking_id)

    return app


def from_environment():
    email = os.environ.get("ADMIN_EMAIL")
    password = os.environ.get("ADMIN_PASSWORD")
    if bool(email) != bool(password):
        raise RuntimeError("Set both ADMIN_EMAIL and ADMIN_PASSWORD to initialize an administrator.")
    admin = Credentials(email=email, password=password) if email else None
    app = create_app(
        Path(os.environ.get("DATABASE_PATH", "tickets.sqlite3")),
        admin,
        seed_demo=os.environ.get("SEED_DEMO_CATALOG") == "1",
    )
    frontend_directory = os.environ.get("FRONTEND_DIRECTORY")
    if frontend_directory:
        app.mount("/", StaticFiles(directory=frontend_directory, html=True), name="frontend")
    return app
