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
  echo "rclone config source is neither a file nor a directory: $RCLONE_CONFIG_SOURCE" >&2
  exit 2
fi

if [ ! -r "$RCLONE_CONFIG" ]; then
  echo "rclone config not readable: $RCLONE_CONFIG" >&2
  exit 2
fi

# The host bind mount must exist before Docker starts this container.
mkdir -p "$RCLONE_MOUNT_PATH" "$RCLONE_CACHE_DIR"

echo "Mounting ${RCLONE_REMOTE_NAME}:${ONEDRIVE_PATH} read-only at ${RCLONE_MOUNT_PATH}..."

# tini forwards stop signals to rclone and reaps child processes.
exec rclone mount "${RCLONE_REMOTE_NAME}:${ONEDRIVE_PATH}" "$RCLONE_MOUNT_PATH" \
  --config "$RCLONE_CONFIG" \
  --read-only \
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
