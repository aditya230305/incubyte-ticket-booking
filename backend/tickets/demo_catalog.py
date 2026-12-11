"""Public sample inventory for a freshly initialized hosted demo."""

from datetime import date, datetime, time, timedelta, timezone

EVENTS = (
    ("BX-M01", "Afterglow Sessions", "Copper Room", "Music", 0, "19:30", 650, 48),
    ("BX-M02", "Vinyl & Velvet", "Studio North", "Music", 4, "20:00", 850, 64),
    ("BX-M03", "Brass Under the Stars", "Lantern Courtyard", "Music", 8, "18:30", 750, 90),
    ("BX-A01", "Light in Layers", "Framehouse Gallery", "Art", 1, "17:30", 250, 38),
    ("BX-A02", "The Colour Room", "Paper Street Studio", "Art", 5, "18:00", 350, 32),
    ("BX-A03", "Between the Frames", "Atrium Project Space", "Art", 10, "16:30", 300, 45),
    ("BX-N01", "Neon After Hours", "The Signal Room", "Night", 0, "22:00", 1000, 75),
    ("BX-N02", "Basement Radio", "Lowline Warehouse", "Night", 6, "21:30", 900, 80),
    ("BX-N03", "Midnight in Stereo", "Amber Hall", "Night", 12, "22:00", 1200, 100),
    ("BX-W01", "Print Your Own Poster", "Ink & Block Studio", "Workshops", 1, "11:00", 550, 18),
    ("BX-W02", "Street Photography Walk", "The Market Gate", "Workshops", 7, "16:00", 450, 22),
    ("BX-W03", "Analog Sound Lab", "Studio North", "Workshops", 11, "15:00", 700, 16),
    ("BX-K01", "Lantern Lane Market", "Lantern Courtyard", "Markets", 0, "17:00", 150, 120),
    ("BX-K02", "Sunday Makers Market", "Mill Yard", "Markets", 8, "12:00", 100, 140),
    ("BX-K03", "Night Bazaar", "The Market Gate", "Markets", 14, "18:00", 200, 125),
    ("BX-O01", "Courtyard Film Club", "Lantern Courtyard", "Film", 3, "19:00", 400, 55),
    ("BX-O02", "Punchlines After Dark", "Copper Room", "Comedy", 9, "20:00", 500, 46),
    ("BX-O03", "Winter Street Rally", "Central Courts", "Sports", 15, "10:00", 300, 70),
)


def demo_rows():
    india = timezone(timedelta(hours=5, minutes=30))
    first_day = max(date(2026, 12, 12), datetime.now(india).date() + timedelta(days=1))
    for code, name, venue, category, offset, local_time, price, seats in EVENTS:
        starts_at = datetime.combine(
            first_day + timedelta(days=offset), time.fromisoformat(local_time), india,
        ).astimezone(timezone.utc).isoformat(timespec="microseconds")
        yield code, name, venue, category, starts_at, price * 100, seats
