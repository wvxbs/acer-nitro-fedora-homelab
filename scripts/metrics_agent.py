#!/usr/bin/env python3
import json
import os
import re
import shutil
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


CONFIG_CANDIDATES = [
    Path(os.environ["HOMELAB_CONFIG_FILE"])
    if os.environ.get("HOMELAB_CONFIG_FILE") else None,
    Path("/etc/nitro-metrics-agent/config.json"),
    Path(__file__).with_name("config.json"),
    Path(__file__).resolve().parents[1] / "compose" / "config.json",
    Path(__file__).resolve().parents[1] / "compose" / "config.example.json",
]
CONFIG_FILE = next(
    (path for path in CONFIG_CANDIDATES if path and path.is_file()),
    None,
)
if CONFIG_FILE is None:
    raise RuntimeError(
        "No configuration file found. Set HOMELAB_CONFIG_FILE or install "
        "/etc/nitro-metrics-agent/config.json."
    )
CONFIG = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
TOKEN = CONFIG.get("security", {}).get("metricsToken", "")
GPU_ENABLED = shutil.which("nvidia-smi") is not None

RAPL = next((
    path for name in ("intel-rapl:0", "amd-rapl:0")
    if (path := Path("/sys/class/powercap") / name).is_dir()
), Path("/sys/class/powercap/intel-rapl:0"))
SYS_CPU = Path("/sys/devices/system/cpu")
FAST_INTERVAL = 2
SLOW_INTERVAL = 60
TM_IDLE_GRACE_SEC = 8
TM_WRITE_THRESHOLD_BPS = 64 * 1024
previous_energy = None
cache_lock = threading.Lock()


def get_time_machine_volumes():
    return {
        volume["id"]: Path(volume["path"])
        for volume in CONFIG.get("timeMachine", [])
        if volume.get("id") and volume.get("path")
    }


TIME_MACHINE_VOLUMES = get_time_machine_volumes()


tm_sessions = {
    key: {"active": False, "bytes": 0, "lastActive": None,
          "lastBytes": None, "lastEndedAt": None}
    for key in TIME_MACHINE_VOLUMES
}
previous_io = {}
metrics_cache = {
    "cpu": {
        "temperatureC": None,
        "powerW": None,
        "powerLimitW": None,
        "freqMHz": None,
        "maxFreqMHz": None,
        "ramUsedBytes": None,
        "ramTotalBytes": None,
        "ramPercent": None,
        "swapUsedBytes": None,
        "swapTotalBytes": None,
        "swapPercent": None,
    },
    "gpuAvailable": GPU_ENABLED,
    "gpu": None,
    "timeMachine": {},
    "timestamp": None,
}

def command(args, timeout=5):
    try:
        result = subprocess.run(
            args,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )

        return (
            result.stdout.strip(),
            result.stderr.strip(),
            result.returncode,
        )

    except subprocess.TimeoutExpired:
        return "", f"Command timed out after {timeout}s: {args[0]}", -1

    except OSError as exc:
        return "", f"Command error ({args[0]}): {exc}", -1


def cpu_temperature():
    output, stderr, rc = command(["sensors"])

    if rc != 0 and not output:
        return None, stderr or "sensors failed"

    patterns = [
        r"Package id 0:\s*\+?(-?\d+(?:\.\d+)?)°C",
        r"Tctl:\s*\+?(-?\d+(?:\.\d+)?)°C",
    ]

    for pattern in patterns:
        match = re.search(pattern, output)

        if match:
            return float(match.group(1)), None

    return None, "CPU package temperature sensor not found"


def cpu_power():
    global previous_energy

    try:
        energy = int((RAPL / "energy_uj").read_text())
        maximum = int((RAPL / "max_energy_range_uj").read_text())

    except (OSError, ValueError) as exc:
        previous_energy = None
        return None, f"RAPL read error: {exc}"

    now = time.monotonic()
    current = (energy, maximum, now)

    if previous_energy is None:
        previous_energy = current
        return None, None

    old_energy, old_maximum, old_time = previous_energy
    previous_energy = current

    elapsed = now - old_time

    if elapsed <= 0 or maximum != old_maximum:
        return None, None

    delta = energy - old_energy

    if delta < 0:
        delta += maximum

    watts = delta / 1_000_000 / elapsed

    if watts >= 0:
        return round(watts, 2), None

    return None, "RAPL power reading out of expected range"


def cpu_frequency():
    frequencies = []
    maximums = []
    for path in SYS_CPU.glob("cpu[0-9]*/cpufreq/scaling_cur_freq"):
        try:
            frequencies.append(int(path.read_text().strip()) / 1000)
        except (OSError, ValueError):
            continue

        max_path = path.with_name("cpuinfo_max_freq")
        try:
            maximums.append(int(max_path.read_text().strip()) / 1000)
        except (OSError, ValueError):
            pass
    if not frequencies:
        try:
            frequencies = [float(v) for v in re.findall(
                r"^cpu MHz\s*:\s*([\d.]+)", Path("/proc/cpuinfo").read_text(), re.M
            )]
        except (OSError, ValueError):
            pass
    return (
        round(sum(frequencies) / len(frequencies), 1) if frequencies else None,
        round(sum(maximums) / len(maximums), 1) if maximums else None,
    )


def memory_info():
    try:
        values = {}
        for line in Path("/proc/meminfo").read_text().splitlines():
            key, raw = line.split(":", 1)
            values[key] = int(raw.strip().split()[0]) * 1024

        ram_total = values["MemTotal"]
        ram_available = values["MemAvailable"]
        swap_total = values.get("SwapTotal", 0)
        swap_free = values.get("SwapFree", 0)
        ram_used = ram_total - ram_available
        swap_used = swap_total - swap_free

        return {
            "ramUsedBytes": ram_used,
            "ramTotalBytes": ram_total,
            "ramPercent": round(ram_used / ram_total * 100, 1),
            "swapUsedBytes": swap_used,
            "swapTotalBytes": swap_total,
            "swapPercent": round(swap_used / swap_total * 100, 1)
            if swap_total else 0,
        }
    except (OSError, ValueError, KeyError, ZeroDivisionError):
        return {
            "ramUsedBytes": None, "ramTotalBytes": None, "ramPercent": None,
            "swapUsedBytes": None, "swapTotalBytes": None, "swapPercent": None,
        }


def cpu_power_limit():
    for path in Path("/sys/class/powercap").glob(
        "intel-rapl:0/constraint_*_power_limit_uw"
    ):
        try:
            value = int(path.read_text().strip()) / 1_000_000
            if value > 0:
                return round(value, 2)
        except (OSError, ValueError):
            continue
    return None


def volume_io(path, samples):
    # Resolve only the block device backing the configured volume.
    try:
        device = path.stat().st_dev
        link = Path("/sys/dev/block") / f"{os.major(device)}:{os.minor(device)}"
        if not link.exists():
            # Filesystems such as Btrfs may report a virtual device number.
            source, _, rc = command(["findmnt", "-n", "-o", "SOURCE", "--target", str(path)])
            if rc or not source.startswith("/dev/"):
                return None
            source = source.split("[", 1)[0]
            link = Path("/sys/class/block") / Path(os.path.realpath(source)).name
        block = link.resolve(strict=True)
        if (block / "partition").exists():
            block = block.parent
        key = str(block)
        if key in samples:
            return samples[key]
        fields = (block / "stat").read_text().split()
        counters = (int(fields[2]) * 512, int(fields[6]) * 512, time.monotonic())
    except (OSError, ValueError, IndexError):
        return None
    previous = previous_io.get(key)
    previous_io[key] = counters
    samples[key] = None
    if not previous or counters[2] <= previous[2]:
        return None
    elapsed = counters[2] - previous[2]
    if counters[0] < previous[0] or counters[1] < previous[1]:
        return None
    samples[key] = {
        "readBytesPerSec": round((counters[0] - previous[0]) / elapsed),
        "writeBytesPerSec": round((counters[1] - previous[1]) / elapsed),
    }
    return samples[key]


def collect_volume_activity():
    # A device can back multiple configured paths; sample it once per cycle.
    result = {}
    now = time.monotonic()
    sampled = {}
    for key, path in TIME_MACHINE_VOLUMES.items():
        io = volume_io(path, sampled)
        session = tm_sessions[key]
        write = (io or {}).get("writeBytesPerSec")
        active = io is not None and max(io.values()) > TM_WRITE_THRESHOLD_BPS
        if active:
            if not session["active"]:
                session["bytes"] = 0
            session["active"] = True
            session["bytes"] += int((write or 0) * FAST_INTERVAL)
            session["lastActive"] = now
        elif session["active"] and now - session["lastActive"] >= TM_IDLE_GRACE_SEC:
            session["lastBytes"] = session["bytes"] or None
            session["lastEndedAt"] = time.time()
            session["active"] = False
            session["bytes"] = 0
        result[key] = {
            "io": io,
            "active": session["active"] if io is not None else None,
            "activeSessionBytes": session["bytes"],
            "lastSessionBytes": session["lastBytes"],
            "lastSessionEndedAt": session["lastEndedAt"],
        }
    return result

def _parse_nv_float(raw):
    if not raw or raw.startswith("["):
        return None

    try:
        return float(raw)

    except ValueError:
        return None


def _parse_nv_int(raw):
    if not raw or raw.startswith("["):
        return None

    try:
        return int(float(raw))

    except ValueError:
        return None


def _parse_nv_str(raw):
    if not raw or raw.startswith("["):
        return None

    return raw


def gpu_info():
    empty = {
        "utilPercent": None,
        "temperatureC": None,
        "powerW": None,
        "powerLimitW": None,
        "vramUsedMiB": None,
        "vramTotalMiB": None,
        "pstate": None,
        "graphicsClockMHz": None,
        "memoryClockMHz": None,
        "memoryUtilPercent": None,
        "encoderUtilPercent": None,
        "decoderUtilPercent": None,
        "graphicsClockMaxMHz": None,
        "memoryClockMaxMHz": None,
    }

    query_fields = ",".join([
        "utilization.gpu",
        "temperature.gpu",
        "power.draw",
        "power.limit",
        "memory.used",
        "memory.total",
        "pstate",
        "clocks.current.graphics",
        "clocks.current.memory",
        "clocks.max.graphics",
        "clocks.max.memory",
        "utilization.memory",
        "utilization.encoder",
        "utilization.decoder",
    ])

    output, stderr, rc = command([
        "nvidia-smi",
        f"--query-gpu={query_fields}",
        "--format=csv,noheader,nounits",
    ])

    if rc != 0 or not output:
        return empty, stderr or "nvidia-smi returned no output"

    try:
        lines = output.splitlines()

        if not lines:
            return empty, "nvidia-smi output empty"

        values = [v.strip() for v in lines[0].split(",")]

        if len(values) < 14:
            return empty, (
                f"Unexpected nvidia-smi column count: {len(values)}"
            )

        parsed = {
            "utilPercent": _parse_nv_float(values[0]),
            "temperatureC": _parse_nv_float(values[1]),
            "powerW": _parse_nv_float(values[2]),
            "powerLimitW": _parse_nv_float(values[3]),
            "vramUsedMiB": _parse_nv_int(values[4]),
            "vramTotalMiB": _parse_nv_int(values[5]),
            "pstate": _parse_nv_str(values[6]),
            "graphicsClockMHz": _parse_nv_int(values[7]),
            "memoryClockMHz": _parse_nv_int(values[8]),
            "graphicsClockMaxMHz": _parse_nv_int(values[9]),
            "memoryClockMaxMHz": _parse_nv_int(values[10]),
            "memoryUtilPercent": _parse_nv_float(values[11]),
            "encoderUtilPercent": _parse_nv_float(values[12]),
            "decoderUtilPercent": _parse_nv_float(values[13]),
        }

        if all(v is None for v in parsed.values()):
            return parsed, "All nvidia-smi fields returned N/A"

        return parsed, None

    except (IndexError, ValueError) as exc:
        return empty, f"nvidia-smi parse error: {exc}"

def _latest_mtime_in_dir(
    target: Path,
    max_entries: int = 2000,
) -> float | None:
    latest = None
    scanned = 0

    try:
        st = target.stat()
        latest = st.st_mtime

    except OSError:
        return None

    for root, dirs, files in os.walk(target):
        for name in dirs + files:
            scanned += 1

            if scanned > max_entries:
                return latest

            entry_path = os.path.join(root, name)

            try:
                mtime = os.lstat(entry_path).st_mtime

                if latest is None or mtime > latest:
                    latest = mtime

            except OSError:
                continue

    return latest


def inspect_time_machine_volumes():
    info = {}

    for vol_id, vol_path in TIME_MACHINE_VOLUMES.items():
        if not vol_path.exists():
            info[vol_id] = {
                "path": str(vol_path),
                "exists": False,
                "bundleName": None,
                "bandsCount": None,
                "lastSyncAt": None,
            }
            continue

        bundle_name = None
        bands_count = None
        last_sync_at = None

        try:
            entries = list(vol_path.iterdir())

        except OSError:
            entries = []

        bundles = [
            e for e in entries
            if e.name.endswith((".sparsebundle", ".backupbundle"))
        ]

        if bundles:
            bundles.sort(
                key=lambda e: e.stat().st_mtime if e.exists() else 0,
                reverse=True,
            )

            primary = bundles[0]
            bundle_name = primary.name

            bands_dir = primary / "bands"

            if bands_dir.is_dir():
                try:
                    band_files = list(bands_dir.iterdir())
                    bands_count = len(band_files)

                    for bf in band_files:
                        try:
                            mt = bf.stat().st_mtime

                            if last_sync_at is None or mt > last_sync_at:
                                last_sync_at = mt

                        except OSError:
                            continue

                except OSError:
                    pass

            if last_sync_at is None:
                last_sync_at = _latest_mtime_in_dir(
                    primary,
                    max_entries=1000,
                )

        else:
            last_sync_at = _latest_mtime_in_dir(
                vol_path,
                max_entries=1000,
            )

        info[vol_id] = {
            "path": str(vol_path),
            "exists": True,
            "bundleName": bundle_name,
            "bandsCount": bands_count,
            "lastSyncAt": round(last_sync_at, 3) if last_sync_at else None,
        }

    return info



def volume_capacity(path):
    try:
        usage = shutil.disk_usage(path)
        return {
            "totalBytes": usage.total, "usedBytes": usage.used,
            "freeBytes": usage.free,
            "percent": round(usage.used / usage.total * 100, 1) if usage.total else None,
        }
    except OSError:
        return None


def fast_collector():
    while True:
        started = time.monotonic()
        power, _ = cpu_power()
        frequency, max_frequency = cpu_frequency()
        memory = memory_info()
        power_limit = cpu_power_limit()
        volumes = collect_volume_activity()
        with cache_lock:
            metrics_cache["cpu"].update(
                powerW=power,
                powerLimitW=power_limit,
                freqMHz=frequency,
                maxFreqMHz=max_frequency,
                **memory,
            )
            for key, data in volumes.items():
                metrics_cache["timeMachine"].setdefault(key, {}).update(data)
            metrics_cache["timestamp"] = time.time()
        time.sleep(max(0, FAST_INTERVAL - (time.monotonic() - started)))


def slow_collector():
    while True:
        started = time.monotonic()
        temperature, _ = cpu_temperature()
        gpu, _ = gpu_info() if GPU_ENABLED else (None, None)
        volumes = inspect_time_machine_volumes()
        for key, path in TIME_MACHINE_VOLUMES.items():
            volumes[key]["filesystem"] = volume_capacity(path) if volumes[key]["exists"] else None
        with cache_lock:
            metrics_cache["cpu"]["temperatureC"] = temperature
            metrics_cache["gpu"] = gpu
            for key, data in volumes.items():
                metrics_cache["timeMachine"].setdefault(key, {}).update(data)
        time.sleep(max(0, SLOW_INTERVAL - (time.monotonic() - started)))


def _build_response_payload():
    with cache_lock:
        return json.dumps(metrics_cache).encode()


class Handler(BaseHTTPRequestHandler):

    def do_GET(self):
        if self.path != "/metrics":
            self.send_error(404)
            return

        if self.headers.get("Authorization") != f"Bearer {TOKEN}":
            self.send_error(401)
            return

        payload = _build_response_payload()

        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

        self.wfile.write(payload)

    def log_message(self, *_):
        pass

if __name__ == "__main__":

    threading.Thread(
        target=fast_collector,
        daemon=True,
        name="fast-collector",
    ).start()

    threading.Thread(
        target=slow_collector,
        daemon=True,
        name="slow-collector",
    ).start()

    ThreadingHTTPServer(
        ("0.0.0.0", 9108),
        Handler,
    ).serve_forever()
