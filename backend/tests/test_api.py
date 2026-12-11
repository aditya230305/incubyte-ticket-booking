import json
import os
import socket
import subprocess
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic, sleep
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


class TicketAPITest(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        self.base = f"http://127.0.0.1:{port}"
        self.admin = {"email": "admin@example.com", "password": "admin-test-password"}
        env = dict(
            os.environ,
            DATABASE_PATH=str(Path(directory.name) / "test.sqlite3"),
            JWT_SECRET="test-key-with-more-than-thirty-two-bytes",
            ADMIN_EMAIL=self.admin["email"],
            ADMIN_PASSWORD=self.admin["password"],
        )
        server = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "tickets.api:from_environment",
             "--factory", "--host", "127.0.0.1", "--port", str(port)],
            cwd=Path(__file__).resolve().parents[1], env=env,
            stdout=subprocess.DEVNULL,
        )

        def stop():
            if server.poll() is None:
                server.terminate()
            server.wait(timeout=5)

        self.addCleanup(stop)
        deadline = monotonic() + 5
        while monotonic() < deadline and server.poll() is None:
            try:
                if self.request("GET", "/openapi.json")[0] == 200:
                    return
            except URLError:
                sleep(0.025)
        self.fail("The API server did not start.")

    def request(self, method, path, data=None, token=None):
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        request = Request(
            self.base + path, method=method, headers=headers,
            data=json.dumps(data).encode() if data is not None else None,
        )
        try:
            response = urlopen(request, timeout=2)
        except HTTPError as error:
            response = error
        with response:
            body = response.read()
            return response.status, json.loads(body) if body else None

    def test_customer_and_admin_workflows(self):
        credentials = {"email": "customer@example.com", "password": "customer-password"}
        self.assertEqual(self.request("GET", "/api/events")[0], 401)
        self.assertEqual(self.request("POST", "/api/auth/register", credentials)[0], 201)
        self.assertEqual(self.request("POST", "/api/auth/register", credentials)[0], 409)
        _, account = self.request("POST", "/api/auth/login", credentials)
        _, staff = self.request("POST", "/api/auth/login", self.admin)
        customer, admin = account["access_token"], staff["access_token"]

        future = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
        payload = {
            "code": "JAZZ-01", "name": "Late Night Jazz", "venue": "City Hall",
            "category": "Music", "starts_at": future, "ticket_price": "249.50",
            "seats_available": 3,
        }
        self.assertEqual(self.request("POST", "/api/events", payload, customer)[0], 403)
        status, event = self.request("POST", "/api/events", payload, admin)
        self.assertEqual(status, 201)
        status, public_events = self.request("GET", "/api/catalog")
        self.assertEqual(status, 200)
        self.assertEqual([item["id"] for item in public_events], [event["id"]])
        self.assertNotIn("code", public_events[0])
        path = f"/api/events/{event['id']}"
        self.assertEqual(self.request("POST", "/api/events", payload, admin)[0], 409)
        _, found = self.request("GET", "/api/events/search?venue=hall&max_price=250", token=customer)
        self.assertEqual([event["code"] for event in found], ["JAZZ-01"])
        self.assertEqual(self.request("POST", f"{path}/book", {"tickets": 1})[0], 401)
        self.assertEqual(self.request("POST", f"{path}/book", {"tickets": True}, customer)[0], 422)
        self.assertEqual(self.request("POST", f"{path}/book", {"tickets": 4}, customer)[0], 409)
        status, booking = self.request("POST", f"{path}/book", {"tickets": 2}, customer)
        self.assertEqual(status, 201)
        self.assertEqual(booking["total_price"], "499.00")
        _, updated_events = self.request("GET", "/api/events", token=customer)
        self.assertEqual((updated_events[0]["joined"], updated_events[0]["seats_available"]), (2, 1))

        edited = {**payload, "ticket_price": "300.00", "seats_available": 1}
        self.assertEqual(self.request("PUT", path, edited, admin)[0], 200)
        _, own = self.request("GET", "/api/bookings/me", token=customer)
        self.assertEqual(own[0]["total_price"], "499.00")
        cancel_path = f"/api/bookings/{booking['id']}/cancel"
        self.assertEqual(self.request("POST", cancel_path, token=admin)[0], 403)
        self.assertEqual(self.request("POST", cancel_path, token=customer)[0], 200)
        self.assertEqual(self.request("POST", cancel_path, token=customer)[0], 409)
        status, event = self.request("POST", f"{path}/add-seats", {"seats": 1}, admin)
        self.assertEqual(status, 200)
        self.assertEqual(event["seats_available"], 4)
        _, updated_events = self.request("GET", "/api/events", token=customer)
        self.assertEqual(updated_events[0]["joined"], 0)
        self.assertEqual(self.request("DELETE", path, token=admin)[0], 409)

    def test_authentication_and_admin_permissions(self):
        credentials = {"email": "member@example.com", "password": "member-password"}
        self.assertEqual(self.request("POST", "/api/auth/register", {**credentials, "email": "invalid"})[0], 422)
        self.assertEqual(self.request("POST", "/api/auth/register", {**credentials, "password": "short"})[0], 422)
        status, registered = self.request("POST", "/api/auth/register", {**credentials, "role": "admin"})
        self.assertEqual((status, registered["role"]), (201, "customer"))
        self.assertNotIn("password", registered)
        self.assertEqual(self.request("POST", "/api/auth/login", {**credentials, "password": "wrong-password"})[0], 401)
        _, session = self.request("POST", "/api/auth/login", credentials)
        token = session["access_token"]
        for method, path, data in (
            ("GET", "/api/events/search", None),
            ("GET", "/api/bookings/me", None),
            ("POST", "/api/events/1/book", {"tickets": 1}),
            ("POST", "/api/bookings/1/cancel", None),
        ):
            with self.subTest(path=path):
                self.assertEqual(self.request(method, path, data)[0], 401)
                self.assertEqual(self.request(method, path, data, "invalid-token")[0], 401)
        self.assertEqual(self.request("POST", "/api/events/1/add-seats", {"seats": 1}, token)[0], 403)
        self.assertEqual(self.request("DELETE", "/api/events/1", token=token)[0], 403)

    def test_event_validation_and_search_filters(self):
        _, account = self.request("POST", "/api/auth/login", self.admin)
        token = account["access_token"]
        now = datetime.now(timezone.utc)
        payload = {
            "code": "JAZZ", "name": "Late Night Jazz", "venue": "City Hall", "category": "Music",
            "starts_at": (now + timedelta(days=2)).isoformat(), "ticket_price": "249.50",
            "seats_available": 2,
        }
        for field, value in (("ticket_price", "2.999"), ("ticket_price", "-1"),
                             ("seats_available", -1), ("starts_at", "2030-01-01T12:00:00"),
                             ("code", "   ")):
            with self.subTest(field=field, value=value):
                self.assertEqual(self.request("POST", "/api/events", {**payload, field: value}, token)[0], 422)
        _, first = self.request("POST", "/api/events", payload, token)
        _, other = self.request("POST", "/api/events", {
            **payload, "code": "SPORT", "name": "Sunday Rally", "venue": "Tennis Club",
            "category": "Sports", "ticket_price": "100.00",
            "starts_at": (now + timedelta(days=4)).isoformat(),
        }, token)
        _, past = self.request("POST", "/api/events", {
            **payload, "code": "PAST", "starts_at": (now - timedelta(days=1)).isoformat(),
        }, token)
        self.assertEqual(self.request("POST", f"/api/events/{past['id']}/book", {"tickets": 1}, token)[0], 409)
        self.assertEqual(self.request("PUT", f"/api/events/{other['id']}", payload, token)[0], 409)
        for query in ("name=jazz", "venue=hall", "category=music", "min_price=200",
                      "max_price=250&min_price=249.50", "name=jazz&venue=hall&category=music"):
            with self.subTest(query=query):
                status, found = self.request("GET", f"/api/events/search?{query}", token=token)
                self.assertEqual(status, 200)
                self.assertEqual([event["id"] for event in found], [first["id"]])
        from urllib.parse import urlencode

        date_query = urlencode({
            "date_from": (now + timedelta(days=1)).isoformat(),
            "date_to": (now + timedelta(days=3)).isoformat(),
        })
        self.assertEqual([event["id"] for event in self.request(
            "GET", f"/api/events/search?{date_query}", token=token
        )[1]], [first["id"]])
        self.assertEqual(self.request("GET", "/api/events/search?min_price=2&max_price=1", token=token)[0], 422)
        self.assertEqual(self.request("DELETE", f"/api/events/{other['id']}", token=token)[0], 204)
        self.assertEqual(self.request("DELETE", f"/api/events/{other['id']}", token=token)[0], 404)
        self.assertEqual(self.request("POST", f"/api/events/{first['id']}/add-seats", {"seats": 0}, token)[0], 422)

    def test_started_booking_cannot_be_cancelled(self):
        _, account = self.request("POST", "/api/auth/login", self.admin)
        token = account["access_token"]
        now = datetime.now(timezone.utc)
        payload = {
            "code": "TIME", "name": "Time Test", "venue": "City Hall", "category": "Talk",
            "starts_at": (now + timedelta(days=2)).isoformat(), "ticket_price": "1.00",
            "seats_available": 1,
        }
        _, event = self.request("POST", "/api/events", payload, token)
        path = f"/api/events/{event['id']}"
        _, booking = self.request("POST", f"{path}/book", {"tickets": 1}, token)
        self.assertEqual(self.request("POST", f"{path}/book", {"tickets": 1}, token)[0], 409)
        payload.update(starts_at=(now - timedelta(days=1)).isoformat(), seats_available=0)
        self.assertEqual(self.request("PUT", path, payload, token)[0], 200)
        self.assertEqual(self.request("POST", f"/api/bookings/{booking['id']}/cancel", token=token)[0], 409)
        _, bookings = self.request("GET", "/api/bookings/me", token=token)
        self.assertEqual(bookings[0]["status"], "confirmed")
        self.assertEqual(self.request("POST", "/api/bookings/999/cancel", token=token)[0], 404)
