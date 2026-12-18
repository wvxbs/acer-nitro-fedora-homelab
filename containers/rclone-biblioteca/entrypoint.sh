#!/usr/bin/env sh
set -eu

: "${RCLONE_REMOTE_NAME:=onedrive}"
: "${ONEDRIVE_PATH:?Set ONEDRIVE_PATH to the remote media folder.}"
: "${RCLONE_MOUNT_PATH:=/media/onedrive}"
: "${RCLONE_CONFIG_SOURCE:=/rclone-source}"
: "${RCLONE_CACHE_DIR:=/cache}"
: "${RCLONE_DIR_CACHE_TIME:=1m}"
: "${RCLONE_VFS_CACHE_MAX_SIZE:=20G}"
: "${RCLONE_VFS_CACHE_MAX_AGE:=12h}"
: "${RCLONE_BUFFER_SIZE:=64M}"
: "${RCLONE_LOG_LEVEL:=INFO}"

if [ -d "$RCLONE_CONFIG_SOURCE" ]; then
  RCLONE_CONFIG="$RCLONE_CONFIG_SOURCE/rclone.conf"
elif [ -f "$RCLONE_CONFIG_SOURCE" ]; then
  RCLONE_CONFIG="$RCLONE_CONFIG_SOURCE"
else
  echo "Invalid rclone config source: $RCLONE_CONFIG_SOURCE" >&2
  exit 2
fi

if [ ! -r "$RCLONE_CONFIG" ]; then
  echo "Rclone config not readable: $RCLONE_CONFIG" >&2
  exit 2
fi

mkdir -p "$RCLONE_MOUNT_PATH" "$RCLONE_CACHE_DIR"

# Remove a stale FUSE mount left by a previous container instance. If it is
# still present and cannot be detached, stop with that error instead of looping.
if awk -v path="$RCLONE_MOUNT_PATH" '$2 == path && $3 ~ /^fuse/ { found = 1 } END { exit !found }' /proc/mounts; then
  echo "Detaching stale FUSE mount at ${RCLONE_MOUNT_PATH}..."
  fusermount3 -uz "$RCLONE_MOUNT_PATH" || {
    echo "Could not detach stale FUSE mount at ${RCLONE_MOUNT_PATH}." >&2
    exit 1
  }
fi

echo "Mounting ${RCLONE_REMOTE_NAME}:${ONEDRIVE_PATH} read-only at ${RCLONE_MOUNT_PATH}..."

exec rclone \
  --config "$RCLONE_CONFIG" \
  mount "${RCLONE_REMOTE_NAME}:${ONEDRIVE_PATH}" "$RCLONE_MOUNT_PATH" \
  --read-only \
  --allow-non-empty \
  --allow-other \
  --uid 1000 --gid 1000 --umask 000 \
  --dir-cache-time "$RCLONE_DIR_CACHE_TIME" \
  --vfs-cache-mode full \
  --vfs-cache-max-size "$RCLONE_VFS_CACHE_MAX_SIZE" \
  --vfs-cache-max-age "$RCLONE_VFS_CACHE_MAX_AGE" \
  --vfs-read-chunk-size 64M \
  --vfs-read-chunk-size-limit 1G \
  --buffer-size "$RCLONE_BUFFER_SIZE" \
  --cache-dir "$RCLONE_CACHE_DIR" \
  --log-level "$RCLONE_LOG_LEVEL"
