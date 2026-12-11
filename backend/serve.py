"""Run Next.js and the local API within a single Render service."""

import signal
import subprocess
import sys
import time


def main():
    processes = []
    stop = False

    def stop_service(_signal, _frame):
        nonlocal stop
        stop = True

    signal.signal(signal.SIGTERM, stop_service)
    signal.signal(signal.SIGINT, stop_service)
    try:
        processes.append(subprocess.Popen([
            sys.executable, "-m", "uvicorn", "tickets.api:from_environment",
            "--factory", "--host", "127.0.0.1", "--port", "8000",
        ]))
        processes.append(subprocess.Popen(["node", "web/server.js"]))
        while not stop:
            for process in processes:
                status = process.poll()
                if status is not None:
                    return status or 1
            time.sleep(0.25)
        return 0
    finally:
        for process in processes:
            if process.poll() is None:
                process.terminate()
        for process in processes:
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


if __name__ == "__main__":
    sys.exit(main())
