#!/usr/bin/env python3
import json
import os
import sys
import threading
from datetime import datetime, timedelta, timezone
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
WISH_FILE = BASE_DIR / "data" / "wish.json"
MAX_BODY = 16 * 1024
WIB = timezone(timedelta(hours=7))
WISH_LOCK = threading.Lock()


def resolve_port():
    if len(sys.argv) > 1:
        try:
            return int(sys.argv[1])
        except ValueError:
            pass
    try:
        return int(os.environ.get("PORT", "14045"))
    except ValueError:
        return 14045


def load_wish_data():
    with WISH_FILE.open("r", encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data, dict):
        raise ValueError("Format wish.json tidak valid.")
    guest_wishes = data.get("guestWishes")
    if not isinstance(guest_wishes, dict):
        guest_wishes = {}
        data["guestWishes"] = guest_wishes
    wishes = guest_wishes.get("initialWishes")
    if not isinstance(wishes, list):
        wishes = []
        guest_wishes["initialWishes"] = wishes
    return data


def parse_id(value):
    try:
        number = int(value)
    except (TypeError, ValueError):
        return None
    return number if number > 0 else None


def next_id(wishes):
    ids = [
        wish_id
        for wish_id in (parse_id(wish.get("id")) for wish in wishes if isinstance(wish, dict))
        if wish_id is not None
    ]
    return (max(ids) if ids else 0) + 1


def clean_wish(payload):
    guest_name = str(payload.get("guestName", "")).strip()
    attendance = str(payload.get("attendance", "")).strip()
    message = str(payload.get("message", "")).strip()
    try:
        guests = int(payload.get("numberOfAttendance", 1))
    except (TypeError, ValueError):
        guests = 1

    if not guest_name:
        raise ValueError("Nama wajib diisi.")
    if not attendance:
        raise ValueError("Kehadiran wajib dipilih.")
    if not message:
        raise ValueError("Ucapan wajib diisi.")
    if len(guest_name) > 60:
        raise ValueError("Nama terlalu panjang.")
    if len(attendance) > 40:
        raise ValueError("Kehadiran tidak valid.")
    if len(message) > 500:
        raise ValueError("Ucapan terlalu panjang.")

    guests = max(1, min(guests, 10))
    return guest_name, attendance, guests, message


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def do_GET(self):
        if self.path.split("?")[0] == "/api/wishes":
            self.send_wishes()
            return
        super().do_GET()

    def do_POST(self):
        if self.path.split("?")[0] != "/api/wishes":
            self.send_error(HTTPStatus.NOT_FOUND)
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0

        if length <= 0 or length > MAX_BODY:
            self.send_json({"error": "Permintaan tidak valid."}, HTTPStatus.BAD_REQUEST)
            return

        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(payload, dict):
                raise ValueError("Format data tidak valid.")
            guest_name, attendance, guests, message = clean_wish(payload)

            with WISH_LOCK:
                data = load_wish_data()
                wishes = data["guestWishes"]["initialWishes"]
                wish = {
                    "id": next_id(wishes),
                    "guestName": guest_name,
                    "attendance": attendance,
                    "numberOfAttendance": guests,
                    "message": message,
                    "createdAt": datetime.now(WIB).strftime("%d-%m-%Y %H:%M:%S"),
                }
                wishes.append(wish)
                temporary = WISH_FILE.with_suffix(".json.tmp")
                with temporary.open("w", encoding="utf-8") as handle:
                    json.dump(data, handle, ensure_ascii=False, indent=2)
                    handle.write("\n")
                os.replace(temporary, WISH_FILE)
        except (ValueError, json.JSONDecodeError) as error:
            self.send_json({"error": str(error)}, HTTPStatus.BAD_REQUEST)
            return
        except OSError:
            self.send_json({"error": "Gagal menyimpan ucapan."}, HTTPStatus.INTERNAL_SERVER_ERROR)
            return

        self.send_json({"wish": wish}, HTTPStatus.CREATED)

    def send_wishes(self):
        try:
            with WISH_LOCK:
                data = load_wish_data()
        except (OSError, ValueError, json.JSONDecodeError):
            self.send_json({"error": "Gagal membaca data ucapan."}, HTTPStatus.INTERNAL_SERVER_ERROR)
            return
        self.send_json(data)

    def send_json(self, payload, status=HTTPStatus.OK):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        if self.path.split("?")[0].endswith(".json"):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, message, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), message % args))


def main():
    port = resolve_port()
    server = ThreadingHTTPServer(("", port), Handler)
    print(f"Wedding invitation running at http://localhost:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
