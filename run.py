#!/usr/bin/env python3
"""Set SimRig up and run it with one command, on Linux, macOS or Windows.

    python3 run.py            # Windows: py run.py

The first run creates the Python environment, installs the packages, builds the front end and
creates the database; later runs redo only what changed. Then Flask serves the site and the
API on one port, and the browser opens on it. Ctrl+C stops it.

    python3 run.py --lan      # also reachable from a phone on the same Wi-Fi
    python3 run.py --dev      # Vite dev server with live reload, plus Flask for the API
    python3 run.py --reset    # start the database again from the seed data
    python3 run.py --port 5050 --no-open
"""

from __future__ import annotations

import argparse
import hashlib
import ipaddress
import os
import shlex
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FRONTEND = ROOT / "frontend"
VENV = ROOT / ".venv"
WINDOWS = os.name == "nt"
VENV_PYTHON = VENV / ("Scripts/python.exe" if WINDOWS else "bin/python")
NODE_MIN = (22, 22)


def say(message: str) -> None:
    print(f"\033[1m[SimRig]\033[0m {message}" if sys.stdout.isatty() and not WINDOWS else f"[SimRig] {message}", flush=True)


def fail(message: str) -> None:
    say(message)
    sys.exit(1)


def run(command: list[str], cwd: Path = ROOT) -> None:
    result = subprocess.run(command, cwd=cwd)
    if result.returncode:
        fail(f"This step failed: {' '.join(command)}")


def digest(*paths: Path) -> str:
    h = hashlib.sha256()
    for path in paths:
        h.update(path.read_bytes() if path.exists() else b"")
    return h.hexdigest()


def stamp_matches(stamp: Path, value: str) -> bool:
    return stamp.exists() and stamp.read_text().strip() == value


def check_tools() -> str:
    if sys.version_info < (3, 10):
        fail(f"Python 3.10 or newer is needed (this is {sys.version.split()[0]}).")
    npm = shutil.which("npm")
    node = shutil.which("node")
    if not npm or not node:
        fail("Node.js 22.22 or newer is needed: https://nodejs.org (it includes npm).")
    version = subprocess.run([node, "--version"], capture_output=True, text=True).stdout.strip().lstrip("v")
    parts = tuple(int(p) for p in version.split(".")[:2])
    if parts < NODE_MIN:
        fail(f"Node.js {NODE_MIN[0]}.{NODE_MIN[1]} or newer is needed (this is {version}).")
    return npm


def python_environment() -> None:
    if not VENV_PYTHON.exists():
        say("Creating the Python environment (.venv)…")
        run([sys.executable, "-m", "venv", str(VENV)])
    requirements = ROOT / "requirements.txt"
    stamp = VENV / ".simrig-requirements"
    if not stamp_matches(stamp, digest(requirements)):
        say("Installing the Python packages…")
        run([str(VENV_PYTHON), "-m", "pip", "install", "--disable-pip-version-check", "-q", "-r", str(requirements)])
        stamp.write_text(digest(requirements))


def node_packages(npm: str) -> None:
    lock = FRONTEND / "package-lock.json"
    stamp = FRONTEND / "node_modules" / ".simrig-lock"
    if not stamp_matches(stamp, digest(lock)):
        say("Installing the front end's packages…")
        run([npm, "ci", "--no-audit", "--no-fund"], cwd=FRONTEND)
        stamp.write_text(digest(lock))


def newest_change(*paths: Path) -> float:
    newest = 0.0
    for path in paths:
        if path.is_file():
            newest = max(newest, path.stat().st_mtime)
        elif path.is_dir():
            for item in path.rglob("*"):
                if item.is_file():
                    newest = max(newest, item.stat().st_mtime)
    return newest


def build(npm: str) -> None:
    built = FRONTEND / "dist" / "index.html"
    sources = [FRONTEND / name for name in ("src", "public", "index.html", "package.json", "vite.config.ts", "tsconfig.app.json")]
    if built.exists() and built.stat().st_mtime >= newest_change(*sources):
        return
    say("Building the front end…")
    run([npm, "run", "build"], cwd=FRONTEND)


def in_use(port: int) -> bool:
    # Vite listens on ::1 on some systems and Flask on 127.0.0.1, so ask both.
    for family, address in ((socket.AF_INET, "127.0.0.1"), (socket.AF_INET6, "::1")):
        try:
            with socket.socket(family, socket.SOCK_STREAM) as sock:
                sock.settimeout(0.5)
                if sock.connect_ex((address, port)) == 0:
                    return True
        except OSError:
            continue  # no IPv6 here
    return False


def free_port(start: int) -> int:
    for port in range(start, start + 50):
        if not in_use(port):
            return port
    fail(f"No free port from {start} to {start + 49}.")
    return start


def lan_address() -> str | None:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("10.255.255.255", 1))  # no packet is sent; this picks the outgoing interface
            return sock.getsockname()[0]
    except OSError:
        return None


def network_info(*command: str) -> str:
    """Optional Linux diagnostics must never prevent startup."""
    try:
        return subprocess.check_output(command, stderr=subprocess.DEVNULL, timeout=2, text=True).strip()
    except (OSError, subprocess.SubprocessError):
        return ""


def phone_instructions(port: int) -> None:
    address = lan_address()
    if not address:
        say(f"Could not detect the LAN address. Use your computer's Wi-Fi IP with port {port}.")
        return
    url = f"http://{address}:{port}/"
    say(f"On a phone on the same Wi-Fi: {url}")
    say(f"Connection test: {url}api/me (expect JSON)")
    if not sys.platform.startswith("linux") or not shutil.which("firewall-cmd"):
        return
    for line in network_info("ip", "-o", "-4", "addr", "show").splitlines():
        fields = line.split()
        if len(fields) < 4 or not fields[3].startswith(address + "/"):
            continue
        network = ipaddress.IPv4Interface(fields[3]).network
        if not network.is_private:
            return
        interface = fields[1].split("@")[0]
        zone = network_info("firewall-cmd", "--get-zone-of-interface", interface)
        if not zone or zone == "no zone":
            zone = network_info("firewall-cmd", "--get-default-zone")
        if not zone:
            return
        rule = f'rule family="ipv4" source address="{network}" port port="{port}" protocol="tcp" accept'
        say("If the phone cannot connect, allow this port for 15 minutes on trusted Wi-Fi only:")
        say(f"sudo firewall-cmd --zone={shlex.quote(zone)} --add-rich-rule={shlex.quote(rule)} --timeout=15m")
        return


def start(command: list[str], cwd: Path, env: dict[str, str] | None = None) -> subprocess.Popen:
    """Each server in a process group of its own, so stopping it also stops what it started
    (Flask's reloader, the node process npm runs)."""
    if WINDOWS:
        return subprocess.Popen(command, cwd=cwd, env=env, creationflags=subprocess.CREATE_NEW_PROCESS_GROUP)
    return subprocess.Popen(command, cwd=cwd, env=env, start_new_session=True)


def stop(process: subprocess.Popen) -> None:
    if process.poll() is not None:
        return
    try:
        if WINDOWS:
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(process.pid)], capture_output=True)
        else:
            os.killpg(process.pid, signal.SIGTERM)
        process.wait(timeout=10)
    except (ProcessLookupError, subprocess.TimeoutExpired):
        if not WINDOWS:
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass


def interrupt(*_: object) -> None:
    raise KeyboardInterrupt


def wait_for(url: str, process: subprocess.Popen, seconds: float = 30) -> None:
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if process.poll() is not None:
            fail("The server stopped while starting; its messages are above.")
        try:
            with urllib.request.urlopen(url, timeout=1):
                return
        except OSError:
            time.sleep(0.3)
    fail(f"The server did not answer at {url}.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Set SimRig up and run it.")
    parser.add_argument("--dev", action="store_true", help="Vite dev server with live reload, plus Flask for the API")
    parser.add_argument("--lan", action="store_true", help="also listen on the local network, for a phone")
    parser.add_argument("--reset", action="store_true", help="start the database again from the seed data")
    parser.add_argument("--port", type=int, default=5000, help="the first port to try (default 5000)")
    parser.add_argument("--no-open", action="store_true", help="do not open a browser")
    args = parser.parse_args()

    os.chdir(ROOT)
    npm = check_tools()
    python_environment()
    node_packages(npm)
    if args.reset:
        say("Starting the database again from the seed data…")
        run([str(VENV_PYTHON), "-m", "flask", "--app", "backend.app", "init-db"])
    if not args.dev:
        build(npm)

    host = "0.0.0.0" if args.lan else "127.0.0.1"
    api_port = free_port(args.port)
    # In development only Vite needs LAN access. It proxies /api to local Flask.
    api_host = "127.0.0.1" if args.dev else host
    flask = [str(VENV_PYTHON), "-m", "flask", "--app", "backend.app", "run", "--host", api_host, "--port", str(api_port)]
    if args.dev:
        flask.append("--debug")
    # Closing the terminal or a plain `kill` stops the servers as Ctrl+C does.
    signal.signal(signal.SIGTERM, interrupt)
    processes = [start(flask, ROOT)]
    try:
        wait_for(f"http://127.0.0.1:{api_port}/api/me", processes[0])
        site_port = api_port
        if args.dev:
            site_port = free_port(5173)
            vite = [npm, "run", "dev", "--", "--port", str(site_port), "--strictPort", "--host", host]
            env = {**os.environ, "SIMRIG_API": f"http://127.0.0.1:{api_port}"}
            processes.append(start(vite, FRONTEND, env))
            wait_for(f"http://127.0.0.1:{site_port}/", processes[1])

        url = f"http://127.0.0.1:{site_port}/"
        say(f"SimRig is running at {url}")
        if args.lan:
            phone_instructions(site_port)
        say("Demo logins: player@simrig.test / simrig-player, staff@simrig.test / simrig-staff")
        say("Press Ctrl+C to stop.")
        if not args.no_open:
            webbrowser.open(url)
        while all(p.poll() is None for p in processes):
            time.sleep(0.5)
        fail("A server stopped; its messages are above.")
    except KeyboardInterrupt:
        say("Stopping…")
    finally:
        for process in processes:
            stop(process)


if __name__ == "__main__":
    main()
