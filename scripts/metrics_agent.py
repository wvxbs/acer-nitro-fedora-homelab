#!/usr/bin/env python3

import json
import os
import re
import shlex
import shutil
import subprocess
import threading
import time

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


# --------------------------------------------------
# ENVIRONMENT
# --------------------------------------------------

def load_project_environment():
    env_file = Path(__file__).resolve().parents[1] / "compose" / ".env"

    if not env_file.is_file():
        return

    managed_keys = {
        "HOST_METRICS_TOKEN",
        "HOST_METRICS_GPU_ENABLED",
        "HOST_METRICS_TIME_MACHINE_ENABLED",
        "HOST_METRICS_CPU_TEMPERATURE_ENABLED",
        "HOST_METRICS_DISK_SMART_ENABLED",
    }

    for index in (1, 2):
        suffix = str(index)
        managed_keys.update({
            f"NITRO_TIME_MACHINE_ID_{suffix}",
            f"NITRO_TIME_MACHINE_PATH_{suffix}",
        })

    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()

        if not line or line.startswith("#"):
            continue

        if line.startswith("export "):
            line = line[7:].lstrip()

        key, separator, raw_value = line.partition("=")
        key = key.strip()

        if not separator or key not in managed_keys or key in os.environ:
            continue

        try:
            parts = shlex.split(raw_value, comments=True, posix=True)
        except ValueError:
            continue

        os.environ[key] = parts[0] if parts else ""


def env_enabled(name, default=False):
    value = os.environ.get(name)

    if value is None:
        return default

    return value.strip().lower() in ("1", "true", "yes", "on")


load_project_environment()

TOKEN = os.environ["HOST_METRICS_TOKEN"]

GPU_ENABLED = env_enabled("HOST_METRICS_GPU_ENABLED")
TIME_MACHINE_ENABLED = env_enabled("HOST_METRICS_TIME_MACHINE_ENABLED", True)
CPU_TEMPERATURE_ENABLED = env_enabled(
    "HOST_METRICS_CPU_TEMPERATURE_ENABLED", True
)
DISK_SMART_ENABLED = env_enabled("HOST_METRICS_DISK_SMART_ENABLED", True)

RAPL = Path("/sys/class/powercap/intel-rapl:0")
SYS_BLOCK = Path("/sys/block")
SYS_CPU = Path("/sys/devices/system/cpu")


# --------------------------------------------------
# TIME MACHINE CONFIGURATION
# --------------------------------------------------

def get_time_machine_volumes():
    if not TIME_MACHINE_ENABLED:
        return {}

    volumes = {}

    for index in (1, 2):
        volume_id = os.environ.get(
            f"NITRO_TIME_MACHINE_ID_{index}", ""
        ).strip()

        volume_path = os.environ.get(
            f"NITRO_TIME_MACHINE_PATH_{index}", ""
        ).strip()

        if not volume_id or not volume_path:
            continue

        volumes[volume_id] = Path(volume_path)

    return volumes


TIME_MACHINE_VOLUMES = get_time_machine_volumes()

TM_WRITE_THRESHOLD_BPS = 64 * 1024
TM_IDLE_GRACE_SEC = 8.0

FAST_INTERVAL = 2
SLOW_INTERVAL = 60

previous_cpu = None
previous_cpu_cores = {}
previous_energy = None
previous_disks = {}
previous_network = {}

tm_sessions = {
    vol_id: {
        "active": False,
        "currentBytes": 0,
        "lastBytes": None,
        "lastEndedAt": None,
        "lastSeenActiveAt": None,
    }
    for vol_id in TIME_MACHINE_VOLUMES
}

cache_lock = threading.Lock()


# --------------------------------------------------
# METRICS CACHE
# --------------------------------------------------

def _new_group_diag(expected_interval):
    return {
        "status": "initializing",
        "expectedIntervalSec": expected_interval,
        "lastSuccessAt": None,
        "lastAttemptAt": None,
        "lastDurationMs": None,
        "consecutiveFailures": 0,
        "lastError": None,
        "lastErrorAt": None,
    }


metrics_cache = {
    "cpu": {
        "percent": None,
        "temperatureC": None,
        "powerW": None,
        "freqMHz": None,
        "maxFreqMHz": None,
        "loadAverage": {
            "1m": None,
            "5m": None,
            "15m": None,
        },
        "processes": None,
        "threads": None,
        "running": None,
        "blocked": None,
        "cores": [],
    },
    "ram": {
        "usedBytes": None,
        "totalBytes": None,
        "percent": None,
    },
    "gpuAvailable": GPU_ENABLED,
    "gpu": {
        "utilPercent": None,
        "temperatureC": None,
        "powerW": None,
        "vramUsedMiB": None,
        "vramTotalMiB": None,
        "pstate": None,
        "graphicsClockMHz": None,
        "memoryClockMHz": None,
        "memoryUtilPercent": None,
        "encoderUtilPercent": None,
        "decoderUtilPercent": None,
    },
    "network": {
        "rxBytesPerSec": None,
        "txBytesPerSec": None,
        "rxTotalBytes": 0,
        "txTotalBytes": 0,
        "interfaces": [],
    },
    "disks": {},
    "timeMachine": {
        vol_id: {
            "path": str(path),
            "exists": False,
            "bundleName": None,
            "bandsCount": None,
            "lastSyncAt": None,
            "lastSessionBytes": None,
            "lastSessionEndedAt": None,
            "activeSessionBytes": 0,
        }
        for vol_id, path in TIME_MACHINE_VOLUMES.items()
    },
    "agent": {
        "startedAt": time.time(),
        "uptimeSec": 0,
        "groups": {
            "cpu": _new_group_diag(FAST_INTERVAL),
            "ram": _new_group_diag(FAST_INTERVAL),
            "network": _new_group_diag(FAST_INTERVAL),
            "disksIo": _new_group_diag(FAST_INTERVAL),
            "temperature": _new_group_diag(SLOW_INTERVAL),
            "gpu": _new_group_diag(SLOW_INTERVAL),
            "disksDiscovery": _new_group_diag(SLOW_INTERVAL),
        },
    },
    "timestamp": None,
}


def record_group_diag(group, success, duration_ms, error=None, partial=False):
    now = time.time()
    diag = metrics_cache["agent"]["groups"][group]

    diag["lastAttemptAt"] = now
    diag["lastDurationMs"] = round(duration_ms, 2)

    if success:
        diag["lastSuccessAt"] = now
        diag["consecutiveFailures"] = 0
        diag["status"] = "degraded" if partial else "ok"

        if error:
            diag["lastError"] = error
            diag["lastErrorAt"] = now
        else:
            diag["lastError"] = None
            diag["lastErrorAt"] = None
    else:
        diag["consecutiveFailures"] += 1
        diag["status"] = "error"
        diag["lastError"] = error or "Collection failed"
        diag["lastErrorAt"] = now


def set_group_disabled(group):
    diag = metrics_cache["agent"]["groups"][group]
    diag["status"] = "disabled"
    diag["lastAttemptAt"] = None
    diag["lastDurationMs"] = None
    diag["lastError"] = None
    diag["lastErrorAt"] = None
    diag["consecutiveFailures"] = 0


# --------------------------------------------------
# COMMAND EXECUTION
# --------------------------------------------------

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


# --------------------------------------------------
# CPU & SYSTEM METRICS (/proc & /sys)
# --------------------------------------------------

def _parse_stat_line(fields):
    values = [int(v) for v in fields[1:]]
    idle = values[3] + (values[4] if len(values) > 4 else 0)
    total = sum(values)

    return total, idle


def _read_cpufreq_khz(cpu_dir, filenames):
    for name in filenames:
        path = cpu_dir / "cpufreq" / name

        try:
            if path.exists():
                return round(int(path.read_text().strip()) / 1000.0, 1)

        except (OSError, ValueError):
            continue

    return None


def _fallback_cpuinfo_mhz():
    freqs = {}
    current_core = None

    try:
        with open("/proc/cpuinfo") as f:
            for line in f:
                if line.startswith("processor"):
                    _, val = line.split(":", 1)
                    current_core = int(val.strip())

                elif line.startswith("cpu MHz") and current_core is not None:
                    _, val = line.split(":", 1)
                    freqs[current_core] = round(float(val.strip()), 1)

    except (OSError, ValueError):
        pass

    return freqs


def cpu_details():
    global previous_cpu, previous_cpu_cores

    total_percent = None
    core_percents = {}
    blocked = None
    now = time.monotonic()

    try:
        with open("/proc/stat") as f:
            for line in f:
                fields = line.split()

                if not fields:
                    continue

                if fields[0] == "cpu":
                    total, idle = _parse_stat_line(fields)

                    if previous_cpu is not None:
                        old_total, old_idle, _ = previous_cpu
                        delta_total = total - old_total
                        delta_idle = idle - old_idle

                        if delta_total > 0:
                            total_percent = round(
                                100.0 * (delta_total - delta_idle) / delta_total,
                                1,
                            )

                    previous_cpu = (total, idle, now)

                elif fields[0].startswith("cpu") and fields[0][3:].isdigit():
                    core_id = int(fields[0][3:])
                    total, idle = _parse_stat_line(fields)
                    prev = previous_cpu_cores.get(core_id)

                    if prev is not None:
                        old_total, old_idle = prev
                        delta_total = total - old_total
                        delta_idle = idle - old_idle

                        if delta_total > 0:
                            core_percents[core_id] = round(
                                100.0 * (delta_total - delta_idle) / delta_total,
                                1,
                            )

                    previous_cpu_cores[core_id] = (total, idle)

                elif fields[0] == "procs_blocked" and len(fields) > 1:
                    blocked = int(fields[1])

    except (OSError, ValueError, IndexError) as exc:
        return None, f"/proc/stat read error: {exc}"

    core_ids = set(core_percents.keys()) | set(previous_cpu_cores.keys())

    try:
        for entry in SYS_CPU.iterdir():
            if entry.name.startswith("cpu") and entry.name[3:].isdigit():
                core_ids.add(int(entry.name[3:]))

    except OSError:
        pass

    fallback_freqs = None
    cores = []
    cur_freqs = []
    max_freqs = []

    for core_id in sorted(core_ids):
        cpu_dir = SYS_CPU / f"cpu{core_id}"

        cur_mhz = _read_cpufreq_khz(
            cpu_dir,
            ("scaling_cur_freq", "cpuinfo_cur_freq"),
        )

        max_mhz = _read_cpufreq_khz(
            cpu_dir,
            ("cpuinfo_max_freq", "scaling_max_freq"),
        )

        if cur_mhz is None:
            if fallback_freqs is None:
                fallback_freqs = _fallback_cpuinfo_mhz()

            cur_mhz = fallback_freqs.get(core_id)

        if cur_mhz is not None:
            cur_freqs.append(cur_mhz)

        if max_mhz is not None:
            max_freqs.append(max_mhz)

        cores.append({
            "core": core_id,
            "utilPercent": core_percents.get(core_id),
            "freqMHz": cur_mhz,
            "maxFreqMHz": max_mhz,
        })

    load_avg = {"1m": None, "5m": None, "15m": None}
    running = None
    threads = None

    try:
        parts = Path("/proc/loadavg").read_text().split()

        load_avg = {
            "1m": float(parts[0]),
            "5m": float(parts[1]),
            "15m": float(parts[2]),
        }

        run_str, total_str = parts[3].split("/", 1)
        running = int(run_str)
        threads = int(total_str)

    except (OSError, ValueError, IndexError):
        pass

    processes = None

    try:
        processes = sum(
            1 for name in os.listdir("/proc") if name.isdigit()
        )

    except OSError:
        pass

    avg_freq = (
        round(sum(cur_freqs) / len(cur_freqs), 1)
        if cur_freqs else None
    )

    max_freq = max(max_freqs) if max_freqs else None

    return {
        "percent": total_percent,
        "freqMHz": avg_freq,
        "maxFreqMHz": max_freq,
        "loadAverage": load_avg,
        "processes": processes,
        "threads": threads,
        "running": running,
        "blocked": blocked,
        "cores": cores,
    }, None


def ram_info():
    try:
        values = {}

        with open("/proc/meminfo") as f:
            for line in f:
                key, raw = line.split(":", 1)
                values[key] = int(raw.strip().split()[0])

        total_kb = values["MemTotal"]
        available_kb = values["MemAvailable"]
        used_kb = total_kb - available_kb

        return {
            "usedBytes": used_kb * 1024,
            "totalBytes": total_kb * 1024,
            "percent": round(100 * used_kb / total_kb, 1),
        }, None

    except (OSError, ValueError, KeyError, ZeroDivisionError) as exc:
        return {
            "usedBytes": None,
            "totalBytes": None,
            "percent": None,
        }, f"/proc/meminfo read error: {exc}"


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

    if 0 <= watts < 250:
        return round(watts, 2), None

    return None, "RAPL power reading out of expected range"


# --------------------------------------------------
# GPU NVIDIA (nvidia-smi)
# --------------------------------------------------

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
        "vramUsedMiB": None,
        "vramTotalMiB": None,
        "pstate": None,
        "graphicsClockMHz": None,
        "memoryClockMHz": None,
        "memoryUtilPercent": None,
        "encoderUtilPercent": None,
        "decoderUtilPercent": None,
    }

    query_fields = ",".join([
        "utilization.gpu",
        "temperature.gpu",
        "power.draw",
        "memory.used",
        "memory.total",
        "pstate",
        "clocks.current.graphics",
        "clocks.current.memory",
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

        if len(values) < 11:
            return empty, (
                f"Unexpected nvidia-smi column count: {len(values)}"
            )

        parsed = {
            "utilPercent": _parse_nv_float(values[0]),
            "temperatureC": _parse_nv_float(values[1]),
            "powerW": _parse_nv_float(values[2]),
            "vramUsedMiB": _parse_nv_int(values[3]),
            "vramTotalMiB": _parse_nv_int(values[4]),
            "pstate": _parse_nv_str(values[5]),
            "graphicsClockMHz": _parse_nv_int(values[6]),
            "memoryClockMHz": _parse_nv_int(values[7]),
            "memoryUtilPercent": _parse_nv_float(values[8]),
            "encoderUtilPercent": _parse_nv_float(values[9]),
            "decoderUtilPercent": _parse_nv_float(values[10]),
        }

        if all(v is None for v in parsed.values()):
            return parsed, "All nvidia-smi fields returned N/A"

        return parsed, None

    except (IndexError, ValueError) as exc:
        return empty, f"nvidia-smi parse error: {exc}"


# --------------------------------------------------
# DISK DISCOVERY
# --------------------------------------------------

def discover_disks():
    disks = {}

    for device in SYS_BLOCK.iterdir():
        name = device.name

        if name.startswith(("loop", "ram", "zram", "dm-", "md")):
            continue

        if (device / "partition").exists():
            continue

        try:
            size = int((device / "size").read_text()) * 512

            model = ""
            model_file = device / "device/model"

            if model_file.exists():
                model = model_file.read_text().strip()

            serial = ""
            serial_file = device / "device/serial"

            if serial_file.exists():
                serial = serial_file.read_text().strip()

            rotational_file = device / "queue/rotational"

            rotational = (
                bool(int(rotational_file.read_text()))
                if rotational_file.exists()
                else None
            )

            disks[name] = {
                "name": name,
                "model": model or None,
                "serial": serial or None,
                "sizeBytes": size,
                "type": (
                    "NVMe" if name.startswith("nvme")
                    else "HDD" if rotational is True
                    else "SSD" if rotational is False
                    else "Unknown"
                ),
                "rotational": rotational,
            }

        except (OSError, ValueError):
            continue

    return disks


# --------------------------------------------------
# DISK I/O STATISTICS
# --------------------------------------------------

def disk_io_stats(name):
    global previous_disks

    try:
        fields = (SYS_BLOCK / name / "stat").read_text().split()

        reads = int(fields[0])
        sectors_read = int(fields[2])
        writes = int(fields[4])
        sectors_written = int(fields[6])
        io_time = int(fields[9])

        now = time.monotonic()

    except (OSError, ValueError, IndexError) as exc:
        return {}, f"/sys/block/{name}/stat read error: {exc}"

    current = {
        "reads": reads,
        "writes": writes,
        "readBytes": sectors_read * 512,
        "writeBytes": sectors_written * 512,
        "ioTimeMs": io_time,
        "time": now,
    }

    previous = previous_disks.get(name)
    previous_disks[name] = current

    if previous is None:
        return {
            "readBytesPerSec": None,
            "writeBytesPerSec": None,
            "readIOPS": None,
            "writeIOPS": None,
            "utilPercent": None,
            "totalReadBytes": current["readBytes"],
            "totalWriteBytes": current["writeBytes"],
        }, None

    elapsed = now - previous["time"]

    if elapsed <= 0:
        return {}, None

    delta_read = current["readBytes"] - previous["readBytes"]
    delta_write = current["writeBytes"] - previous["writeBytes"]

    delta_reads = reads - previous["reads"]
    delta_writes = writes - previous["writes"]

    delta_io = io_time - previous["ioTimeMs"]

    if min(delta_read, delta_write, delta_reads, delta_writes, delta_io) < 0:
        return {}, None

    return {
        "readBytesPerSec": round(delta_read / elapsed),
        "writeBytesPerSec": round(delta_write / elapsed),
        "readIOPS": round(delta_reads / elapsed, 1),
        "writeIOPS": round(delta_writes / elapsed, 1),
        "utilPercent": round(
            min(100, delta_io / (elapsed * 1000) * 100),
            1,
        ),
        "totalReadBytes": current["readBytes"],
        "totalWriteBytes": current["writeBytes"],
    }, None


# --------------------------------------------------
# DISK FILESYSTEM INFORMATION
# --------------------------------------------------

def filesystem_info():
    output, _, _ = command([
        "lsblk",
        "--json",
        "--bytes",
        "--output",
        "NAME,TYPE,MOUNTPOINTS,FSTYPE",
    ])

    try:
        devices = json.loads(output)["blockdevices"]

    except (ValueError, KeyError, TypeError):
        return {}

    result = {}

    def process(device, parent=None):
        name = device.get("name")
        device_type = device.get("type")

        if device_type == "disk":
            parent = name

        if device_type in ("disk", "part", "lvm", "crypt") and parent:
            mountpoints = device.get("mountpoints") or []

            for mountpoint in mountpoints:
                if not mountpoint:
                    continue

                try:
                    usage = shutil.disk_usage(mountpoint)

                    result.setdefault(parent, []).append({
                        "partition": name,
                        "mountpoint": mountpoint,
                        "filesystem": device.get("fstype"),
                        "totalBytes": usage.total,
                        "usedBytes": usage.used,
                        "freeBytes": usage.free,
                        "percent": (
                            round(usage.used / usage.total * 100, 1)
                            if usage.total else None
                        ),
                    })

                except OSError:
                    continue

        for child in device.get("children") or []:
            process(child, parent)

    for device in devices:
        process(device)

    return result


# --------------------------------------------------
# TIME MACHINE VOLUME INSPECTION
# --------------------------------------------------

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


def _find_disk_name_for_path(
    disks_snapshot: dict,
    target_path: str,
) -> str | None:
    best_name = None
    best_len = -1
    clean_target = target_path.rstrip("/") or "/"

    for disk_name, disk_obj in disks_snapshot.items():
        for fs in disk_obj.get("filesystems") or []:
            mp = (fs.get("mountpoint") or "").rstrip("/") or "/"

            matches = (
                clean_target.startswith("/")
                if mp == "/"
                else clean_target == mp or clean_target.startswith(f"{mp}/")
            )

            if matches and len(mp) > best_len:
                best_len = len(mp)
                best_name = disk_name

    return best_name


def update_tm_sessions(
    disks_snapshot: dict,
    now_mono: float,
    now_wall: float,
):
    for vol_id, vol_path in TIME_MACHINE_VOLUMES.items():
        sess = tm_sessions[vol_id]

        disk_name = _find_disk_name_for_path(
            disks_snapshot,
            str(vol_path),
        )

        io = (disks_snapshot.get(disk_name) or {}).get("io") or {}

        write_bps = io.get("writeBytesPerSec")
        read_bps = io.get("readBytesPerSec")

        has_io = write_bps is not None and read_bps is not None

        is_active = bool(
            has_io
            and (
                write_bps > TM_WRITE_THRESHOLD_BPS
                or read_bps > TM_WRITE_THRESHOLD_BPS
            )
        )

        if is_active:
            if not sess["active"]:
                sess["active"] = True
                sess["currentBytes"] = 0

            if write_bps and write_bps > 0:
                sess["currentBytes"] += int(write_bps * FAST_INTERVAL)

            sess["lastSeenActiveAt"] = now_mono

        else:
            if (
                sess["active"]
                and sess["lastSeenActiveAt"] is not None
                and (now_mono - sess["lastSeenActiveAt"]) >= TM_IDLE_GRACE_SEC
            ):
                if sess["currentBytes"] > 0:
                    sess["lastBytes"] = sess["currentBytes"]
                    sess["lastEndedAt"] = round(now_wall, 3)

                sess["active"] = False
                sess["currentBytes"] = 0


# --------------------------------------------------
# SMART INFORMATION
# --------------------------------------------------

def smart_disabled():
    return {
        "available": False,
        "state": "disabled",
        "health": None,
        "temperatureC": None,
        "powerOnHours": None,
        "percentageUsed": None,
        "availableSparePercent": None,
        "criticalWarning": None,
        "reallocatedSectors": None,
        "pendingSectors": None,
        "uncorrectableSectors": None,
        "dataUnitsWritten": None,
        "dataUnitsRead": None,
    }


def smart_info(name):
    output, _, _ = command([
        "smartctl",
        "-a",
        "-j",
        "-n",
        "standby",
        f"/dev/{name}",
    ], timeout=10)

    unavailable = {
        "available": False,
        "state": "error",
        "health": None,
        "temperatureC": None,
        "powerOnHours": None,
        "percentageUsed": None,
        "availableSparePercent": None,
        "criticalWarning": None,
        "reallocatedSectors": None,
        "pendingSectors": None,
        "uncorrectableSectors": None,
        "dataUnitsWritten": None,
        "dataUnitsRead": None,
    }

    try:
        data = json.loads(output)

    except (ValueError, TypeError):
        return unavailable

    smartctl = data.get("smartctl", {})
    messages = smartctl.get("messages", [])

    message_text = " ".join(
        str(message.get("string", ""))
        for message in messages
    )

    if re.search(r"standby|sleep mode", message_text, re.I):
        return {
            **unavailable,
            "state": "standby",
        }

    nvme = data.get("nvme_smart_health_information_log") or {}

    ata = (
        data.get("ata_smart_attributes", {}).get("table")
        or []
    )

    has_smart_data = bool(
        nvme
        or ata
        or data.get("smart_status") is not None
    )

    if not has_smart_data:
        return {
            **unavailable,
            "state": "unsupported",
        }

    result = {
        **unavailable,
        "available": True,
        "state": "ready",
    }

    health = data.get("smart_status")

    if health is not None:
        result["health"] = health.get("passed")

    if nvme:
        result["temperatureC"] = nvme.get("temperature")
        result["percentageUsed"] = nvme.get("percentage_used")
        result["availableSparePercent"] = nvme.get("available_spare")
        result["criticalWarning"] = nvme.get("critical_warning")
        result["powerOnHours"] = nvme.get("power_on_hours")
        result["dataUnitsWritten"] = nvme.get("data_units_written")
        result["dataUnitsRead"] = nvme.get("data_units_read")

    for attribute in ata:
        attr_name = attribute.get("name", "")
        raw = attribute.get("raw") or {}

        if attr_name in (
            "Temperature_Celsius",
            "Airflow_Temperature_Cel",
        ):
            raw_string = str(raw.get("string") or "")

            match = re.search(
                r"(?<!\d)(-?\d{1,3})(?!\d)",
                raw_string,
            )

            temperature = None

            if match:
                candidate = int(match.group(1))

                if -20 <= candidate <= 120:
                    temperature = candidate

            if temperature is None:
                raw_value = raw.get("value")

                if isinstance(raw_value, (int, float)):
                    candidate = int(raw_value)

                    if -20 <= candidate <= 120:
                        temperature = candidate

            if temperature is not None:
                result["temperatureC"] = temperature

            continue

        raw_value = raw.get("value")

        if raw_value is None:
            continue

        if attr_name == "Power_On_Hours":
            result["powerOnHours"] = raw_value

        elif attr_name == "Reallocated_Sector_Ct":
            result["reallocatedSectors"] = raw_value

        elif attr_name == "Current_Pending_Sector":
            result["pendingSectors"] = raw_value

        elif attr_name == "Offline_Uncorrectable":
            result["uncorrectableSectors"] = raw_value

        elif attr_name == "Percent_Lifetime_Remain":
            result["percentageUsed"] = max(0, 100 - raw_value)

    if result["temperatureC"] is None:
        result["temperatureC"] = (
            data.get("temperature", {}).get("current")
        )

    return result


# --------------------------------------------------
# NETWORK INFORMATION
# --------------------------------------------------

def network_info():
    global previous_network

    result = {
        "rxBytesPerSec": None,
        "txBytesPerSec": None,
        "rxTotalBytes": 0,
        "txTotalBytes": 0,
        "interfaces": [],
        "interfaceDetails": [],
    }

    now = time.monotonic()

    try:
        lines = Path("/proc/net/dev").read_text().splitlines()[2:]

    except OSError as exc:
        return result, f"/proc/net/dev read error: {exc}"

    current = {}
    interfaces = []
    interface_details = []

    for line in lines:
        try:
            name, values = line.split(":", 1)
            name = name.strip()

            interface = Path("/sys/class/net") / name

            if not (interface / "device").exists():
                continue

            operstate = (interface / "operstate").read_text().strip()

            if operstate != "up":
                continue

            fields = values.split()

            rx_bytes = int(fields[0])
            tx_bytes = int(fields[8])

            is_wireless = (interface / "wireless").exists()
            interface_type = "wifi" if is_wireless else "ethernet"

            speed_mbps = None
            speed_file = interface / "speed"

            try:
                speed = int(speed_file.read_text().strip())

                if speed > 0:
                    speed_mbps = speed

            except (OSError, ValueError):
                pass

            duplex = None

            try:
                raw_duplex = (
                    (interface / "duplex").read_text().strip().lower()
                )

                if raw_duplex in ("full", "half"):
                    duplex = raw_duplex

            except OSError:
                pass

            current[name] = {
                "rx": rx_bytes,
                "tx": tx_bytes,
            }

            interfaces.append(name)

            interface_details.append({
                "name": name,
                "type": interface_type,
                "speedMbps": speed_mbps,
                "duplex": duplex,
                "state": operstate,
            })

        except (ValueError, IndexError, OSError):
            continue

    total_rx_rate = 0
    total_tx_rate = 0
    has_previous = False

    for name, counters in current.items():
        previous = previous_network.get(name)

        if previous is not None:
            elapsed = now - previous["time"]

            if elapsed > 0:
                rx_delta = counters["rx"] - previous["rx"]
                tx_delta = counters["tx"] - previous["tx"]

                if rx_delta >= 0 and tx_delta >= 0:
                    total_rx_rate += rx_delta / elapsed
                    total_tx_rate += tx_delta / elapsed
                    has_previous = True

        previous_network[name] = {
            **counters,
            "time": now,
        }

    for name in list(previous_network):
        if name not in current:
            del previous_network[name]

    result.update({
        "rxBytesPerSec": (
            round(total_rx_rate) if has_previous else None
        ),
        "txBytesPerSec": (
            round(total_tx_rate) if has_previous else None
        ),
        "rxTotalBytes": sum(v["rx"] for v in current.values()),
        "txTotalBytes": sum(v["tx"] for v in current.values()),
        "interfaces": interfaces,
        "interfaceDetails": interface_details,
    })

    return result, None


# --------------------------------------------------
# COLLECTORS
# --------------------------------------------------

def fast_collector():
    while True:
        started = time.monotonic()

        # 1. CPU & RAPL power
        t0 = time.monotonic()

        details, cpu_err = cpu_details()
        power_w, power_err = cpu_power()

        cpu_dur = (time.monotonic() - t0) * 1000.0

        # 2. Network
        t0 = time.monotonic()

        network, net_err = network_info()

        net_dur = (time.monotonic() - t0) * 1000.0

        # 3. RAM
        t0 = time.monotonic()

        ram, ram_err = ram_info()

        ram_dur = (time.monotonic() - t0) * 1000.0

        # 4. Disk I/O
        t0 = time.monotonic()

        with cache_lock:
            disk_names = list(metrics_cache["disks"].keys())

        disk_updates = {}
        disk_io_err = None

        for name in disk_names:
            stats, err = disk_io_stats(name)
            disk_updates[name] = stats

            if err and not disk_io_err:
                disk_io_err = err

        disk_io_dur = (time.monotonic() - t0) * 1000.0

        now_mono = time.monotonic()
        now_wall = time.time()

        with cache_lock:
            if details is not None:
                metrics_cache["cpu"].update(details)

            metrics_cache["cpu"]["powerW"] = power_w

            record_group_diag(
                "cpu",
                success=(details is not None),
                duration_ms=cpu_dur,
                error=cpu_err or power_err,
                partial=(details is not None and power_err is not None),
            )

            metrics_cache["ram"] = ram

            record_group_diag(
                "ram",
                success=(ram_err is None),
                duration_ms=ram_dur,
                error=ram_err,
            )

            metrics_cache["network"] = network

            record_group_diag(
                "network",
                success=(net_err is None),
                duration_ms=net_dur,
                error=net_err,
            )

            for name, stats in disk_updates.items():
                if name in metrics_cache["disks"]:
                    metrics_cache["disks"][name]["io"] = stats

            record_group_diag(
                "disksIo",
                success=(disk_io_err is None),
                duration_ms=disk_io_dur,
                error=disk_io_err,
            )

            if TIME_MACHINE_ENABLED:
                update_tm_sessions(
                    metrics_cache["disks"],
                    now_mono,
                    now_wall,
                )

                for vol_id, sess in tm_sessions.items():
                    if vol_id in metrics_cache["timeMachine"]:
                        metrics_cache["timeMachine"][vol_id].update({
                            "lastSessionBytes": sess["lastBytes"],
                            "lastSessionEndedAt": sess["lastEndedAt"],
                            "activeSessionBytes": (
                                sess["currentBytes"] if sess["active"] else 0
                            ),
                        })

            metrics_cache["timestamp"] = now_wall

        elapsed = time.monotonic() - started

        time.sleep(max(0, FAST_INTERVAL - elapsed))


def slow_collector():
    while True:
        started = time.monotonic()

        # 1. CPU Temperature
        t0 = time.monotonic()

        if CPU_TEMPERATURE_ENABLED:
            temperature, temp_err = cpu_temperature()
        else:
            temperature = None
            temp_err = None

        temp_dur = (time.monotonic() - t0) * 1000.0

        # 2. GPU NVIDIA
        t0 = time.monotonic()

        if GPU_ENABLED:
            gpu, gpu_err = gpu_info()
        else:
            gpu = {key: None for key in metrics_cache["gpu"]}
            gpu_err = None

        gpu_dur = (time.monotonic() - t0) * 1000.0

        # 3. Disk Discovery + Filesystems + SMART + Time Machine
        t0 = time.monotonic()

        disk_disc_err = None
        disk_updates = {}
        disks = {}
        tm_info = {}

        try:
            disks = discover_disks()
            filesystems = filesystem_info()

            for name, info in disks.items():
                disk_updates[name] = {
                    **info,
                    "filesystems": filesystems.get(name, []),
                    "smart": (
                        smart_info(name)
                        if DISK_SMART_ENABLED
                        else smart_disabled()
                    ),
                    "io": {},
                }

            if TIME_MACHINE_ENABLED:
                tm_info = inspect_time_machine_volumes()

        except Exception as exc:
            disk_disc_err = f"Disk discovery error: {exc}"

        disk_disc_dur = (time.monotonic() - t0) * 1000.0

        with cache_lock:
            metrics_cache["cpu"]["temperatureC"] = temperature

            if CPU_TEMPERATURE_ENABLED:
                record_group_diag(
                    "temperature",
                    success=(temp_err is None),
                    duration_ms=temp_dur,
                    error=temp_err,
                )
            else:
                set_group_disabled("temperature")

            metrics_cache["gpu"] = gpu
            metrics_cache["gpuAvailable"] = GPU_ENABLED

            if GPU_ENABLED:
                record_group_diag(
                    "gpu",
                    success=(gpu_err is None),
                    duration_ms=gpu_dur,
                    error=gpu_err,
                )
            else:
                set_group_disabled("gpu")

            if disk_disc_err is None:
                for name, info in disk_updates.items():
                    old = metrics_cache["disks"].get(name, {})
                    info["io"] = old.get("io", {})
                    metrics_cache["disks"][name] = info

                for name in list(metrics_cache["disks"]):
                    if name not in disks:
                        del metrics_cache["disks"][name]
                        previous_disks.pop(name, None)

                if TIME_MACHINE_ENABLED:
                    for vol_id, vol_data in tm_info.items():
                        prev_tm = metrics_cache["timeMachine"].get(vol_id, {})

                        metrics_cache["timeMachine"][vol_id] = {
                            **prev_tm,
                            **vol_data,
                        }

            record_group_diag(
                "disksDiscovery",
                success=(disk_disc_err is None),
                duration_ms=disk_disc_dur,
                error=disk_disc_err,
            )

        elapsed = time.monotonic() - started

        time.sleep(max(0, SLOW_INTERVAL - elapsed))


# --------------------------------------------------
# HTTP SERVER
# --------------------------------------------------

def _build_response_payload():
    now = time.time()

    with cache_lock:
        snapshot = json.loads(json.dumps(metrics_cache))

    agent = snapshot["agent"]
    agent["uptimeSec"] = round(now - agent["startedAt"], 1)

    for diag in agent["groups"].values():
        if diag["status"] == "disabled":
            continue

        last_ok = diag.get("lastSuccessAt")
        expected = diag.get("expectedIntervalSec", FAST_INTERVAL)

        if last_ok is not None and (now - last_ok) > (expected * 3):
            diag["status"] = "stale"

    return json.dumps(snapshot).encode()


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


# --------------------------------------------------
# MAIN
# --------------------------------------------------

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