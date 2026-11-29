#!/usr/bin/env bash
# #381 probe, read-only: summarises the attached phone's logcat and gfxinfo for the app's Skia surfaces.
# Uses only `adb logcat -d` and `adb shell dumpsys gfxinfo`: no taps, no installs.
# Usage: scripts/repro-381-skia-surfaces.sh [package]   (default com.locals.mobile)
set -euo pipefail
pkg="${1:-com.locals.mobile}"
pid="$(adb shell pidof "$pkg" | tr -d '\r')"
[ -n "$pid" ] || { echo "$pkg isn't running" >&2; exit 1; }
log="$(mktemp)"
trap 'rm -f "$log"' EXIT
adb logcat -d -v threadtime --pid="$pid" > "$log"

echo "== $pkg pid $pid, log $(head -1 "$log" | cut -c1-18) .. $(tail -1 "$log" | cut -c1-18)"
echo "== SurfaceTextures created (id, time, size) =="
awk -v p="$pid" '
  $0 ~ "Creating surface for consumer SurfaceTexture-0-" p "-" { match($0, /SurfaceTexture-0-[0-9]+-[0-9]+/); n = split(substr($0, RSTART, RLENGTH), a, "-"); id = a[n]; t = $2 }
  /SkiaTextureView: onSurfaceTextureAvailable/ { if (!(id in seen)) { seen[id] = 1; print "  ST-" id, t, $NF } }
' "$log"
echo "== updateTexImage failures (one per TextureView draw), per SurfaceTexture =="
grep -o "SurfaceTexture-0-$pid-[0-9]*\] updateTexImage" "$log" | sed "s/SurfaceTexture-0-$pid-/ST-/; s/\] updateTexImage//" | sort | uniq -c | sort -rn | head -10
echo "== the loudest surface, failures a second =="
top="$(grep -o "SurfaceTexture-0-$pid-[0-9]*\] updateTexImage" "$log" | sort | uniq -c | sort -rn | head -1 | awk '{print $2}' | tr -d ']')"
[ -n "$top" ] && grep -F "$top] updateTexImage" "$log" | awk '{print substr($2,1,8)}' | uniq -c | awk '{printf "%s=%s ", $2, $1} END {print ""}' || true
echo "== AR sessions =="
grep -E "Entering ArSession_create|AR session (resumed|paused)" "$log" | awk '{print "  " $2, substr($0, index($0, $6))}' | cut -c1-100
echo "== SurfaceTextures holding graphic buffers now (live) =="
adb shell dumpsys gfxinfo "$pkg" | grep -o "SurfaceTexture-0-$pid-[0-9]*" | sort | uniq -c || echo "  none"
