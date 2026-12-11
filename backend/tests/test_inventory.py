import sqlite3
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier

from tickets.inventory import BookingConflict, book, cancel


class InventoryRaceTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "test.sqlite3"
        with closing(sqlite3.connect(self.path)) as connection, connection:
            connection.executescript("""
                CREATE TABLE events (
                    id INTEGER PRIMARY KEY,
                    seats_available INTEGER NOT NULL CHECK (seats_available >= 0),
                    price_cents INTEGER NOT NULL,
                    starts_at TEXT NOT NULL
                );
                CREATE TABLE bookings (
                    id INTEGER PRIMARY KEY,
                    event_id INTEGER NOT NULL REFERENCES events(id),
                    user_id INTEGER NOT NULL,
                    tickets INTEGER NOT NULL,
                    total_cents INTEGER NOT NULL,
                    booked_at TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'confirmed'
                );
                INSERT INTO events VALUES (1, 1, 25000, '2099-01-01T00:00:00.000000+00:00');
            """)

    def race(self, operation):
        ready = Barrier(2)

        def worker():
            ready.wait(timeout=5)
            try:
                operation()
                return "success"
            except BookingConflict:
                return "conflict"

        with ThreadPoolExecutor(max_workers=2) as pool:
            first = pool.submit(worker)
            second = pool.submit(worker)
            self.assertCountEqual([first.result(), second.result()], ["success", "conflict"])

    def inventory_and_bookings(self):
        with closing(sqlite3.connect(self.path)) as connection:
            available = connection.execute(
                "SELECT seats_available FROM events WHERE id = 1"
            ).fetchone()[0]
            bookings = connection.execute(
                "SELECT status, tickets, total_cents FROM bookings ORDER BY id"
            ).fetchall()
        return available, bookings

    def test_two_concurrent_bookings_cannot_claim_the_last_seat(self):
        self.race(lambda: book(self.path, event_id=1, user_id=1, tickets=1))
        self.assertEqual(self.inventory_and_bookings(), (0, [("confirmed", 1, 25000)]))

    def test_concurrent_cancellations_restore_the_seat_once(self):
        booking_id = book(self.path, event_id=1, user_id=1, tickets=1)
        self.race(lambda: cancel(self.path, booking_id=booking_id, user_id=1))
        self.assertEqual(self.inventory_and_bookings(), (1, [("cancelled", 1, 25000)]))

    def test_failed_booking_insert_rolls_back_inventory(self):
        with closing(sqlite3.connect(self.path)) as connection, connection:
            connection.execute("""
                CREATE TRIGGER reject_booking BEFORE INSERT ON bookings
                BEGIN SELECT RAISE(ABORT, 'synthetic failure'); END
            """)
        with self.assertRaises(sqlite3.IntegrityError):
            book(self.path, event_id=1, user_id=1, tickets=1)
        self.assertEqual(self.inventory_and_bookings(), (1, []))

    def test_failed_seat_restore_rolls_back_cancellation(self):
        booking_id = book(self.path, event_id=1, user_id=1, tickets=1)
        with closing(sqlite3.connect(self.path)) as connection, connection:
            connection.execute("""
                CREATE TRIGGER reject_restore BEFORE UPDATE OF seats_available ON events
                BEGIN SELECT RAISE(ABORT, 'synthetic failure'); END
            """)
        with self.assertRaises(sqlite3.IntegrityError):
            cancel(self.path, booking_id=booking_id, user_id=1)
        self.assertEqual(self.inventory_and_bookings(), (0, [("confirmed", 1, 25000)]))

    def test_booking_total_above_sqlite_integer_limit_is_rejected(self):
        with closing(sqlite3.connect(self.path)) as connection, connection:
            connection.execute("UPDATE events SET seats_available=1000000000, price_cents=9999999999")
        with self.assertRaisesRegex(BookingConflict, "total"):
            book(self.path, event_id=1, user_id=1, tickets=1_000_000_000)
        self.assertEqual(self.inventory_and_bookings(), (1_000_000_000, []))
