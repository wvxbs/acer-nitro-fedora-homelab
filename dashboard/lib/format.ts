const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

export function formatMetricValue(
    n: number | null | undefined,
    suffix = "",
    digits = 1,
): string {
    if (n == null || !Number.isFinite(n)) return "—";
    return `${n.toFixed(digits)}${suffix}`;
}

export function formatBytes(bytes: number | null | undefined): string {
    if (bytes == null || !Number.isFinite(bytes)) return "—";

    let size = bytes;
    let index = 0;

    while (size >= 1024 && index < BYTE_UNITS.length - 1) {
        size /= 1024;
        index++;
    }

    return `${size.toFixed(1)} ${BYTE_UNITS[index]}`;
}

export function formatGigabytesFromBytes(
    bytes: number | null | undefined,
): string {
    if (bytes == null || !Number.isFinite(bytes)) return "—";
    return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}

export function formatGigabytesFromMiB(
    mib: number | null | undefined,
): string {
    if (mib == null || !Number.isFinite(mib)) return "—";
    return `${(mib / 1024).toFixed(1)} GB`;
}
