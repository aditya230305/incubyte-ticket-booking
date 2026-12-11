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
        path = f"/api/events/{event['id']}"
        self.assertEqual(self.request("POST", "/api/events", payload, admin)[0], 409)
        _, found = self.request("GET", "/api/events/search?venue=hall&max_price=250", token=customer)
        self.assertEqual([event["code"] for event in found], ["JAZZ-01"])
        self.assertEqual(self.request("POST", f"{path}/book", {"tickets": True}, customer)[0], 422)
        self.assertEqual(self.request("POST", f"{path}/book", {"tickets": 4}, customer)[0], 409)
        status, booking = self.request("POST", f"{path}/book", {"tickets": 2}, customer)
        self.assertEqual(status, 201)
        self.assertEqual(booking["total_price"], "499.00")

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
        self.assertEqual(self.request("DELETE", path, token=admin)[0], 409)
