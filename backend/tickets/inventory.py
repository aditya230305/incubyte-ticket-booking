import sqlite3
from contextlib import closing, contextmanager
from datetime import datetime, timezone
from pathlib import Path


class BookingConflict(ValueError):
    """The booking cannot be changed in its current state."""


class BookingNotFound(LookupError):
    """An event or booking does not exist."""


@contextmanager
def write_transaction(path: Path):
    with closing(sqlite3.connect(path, timeout=10, isolation_level=None)) as connection:
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("BEGIN IMMEDIATE")
        try:
            yield connection
            connection.commit()
        except BaseException:
            connection.rollback()
            raise


def utc_timestamp() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="microseconds")


def book(path: Path, *, event_id: int, user_id: int, tickets: int) -> int:
    if type(tickets) is not int or tickets < 1:
        raise ValueError("Ticket count must be a positive whole number.")

    with write_transaction(path) as connection:
        event = connection.execute(
            "SELECT price_cents, starts_at FROM events WHERE id = ?", (event_id,)
        ).fetchone()
        if event is None:
            raise BookingNotFound("Event not found.")

        now = utc_timestamp()
        if event["starts_at"] <= now:
            raise BookingConflict("This event has already started.")
        total_cents = tickets * event["price_cents"]
        if total_cents > 2**63 - 1:
            raise BookingConflict("The booking total exceeds the supported amount.")
        updated = connection.execute(
            """UPDATE events SET seats_available = seats_available - ?
               WHERE id = ? AND seats_available >= ?""",
            (tickets, event_id, tickets),
        )
        if updated.rowcount != 1:
            raise BookingConflict("There are not enough seats available.")

        booking = connection.execute(
            """INSERT INTO bookings (event_id, user_id, tickets, total_cents, booked_at)
               VALUES (?, ?, ?, ?, ?)""",
            (event_id, user_id, tickets, total_cents, now),
        )
        return booking.lastrowid


def cancel(path: Path, *, booking_id: int, user_id: int) -> None:
    with write_transaction(path) as connection:
        booking = connection.execute(
            """SELECT bookings.user_id, bookings.event_id, bookings.tickets, events.starts_at
               FROM bookings JOIN events ON events.id = bookings.event_id
               WHERE bookings.id = ?""",
            (booking_id,),
        ).fetchone()
        if booking is None:
            raise BookingNotFound("Booking not found.")
        if booking["user_id"] != user_id:
            raise PermissionError("Only the booking owner can cancel.")
        if booking["starts_at"] <= utc_timestamp():
            raise BookingConflict("This event has already started.")

        updated = connection.execute(
            "UPDATE bookings SET status = 'cancelled' WHERE id = ? AND status = 'confirmed'",
            (booking_id,),
        )
        if updated.rowcount != 1:
            raise BookingConflict("This booking has already been cancelled.")
        connection.execute(
            "UPDATE events SET seats_available = seats_available + ? WHERE id = ?",
            (booking["tickets"], booking["event_id"]),
        )
