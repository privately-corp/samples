#!/usr/bin/env bash
# Builds a release binary and wraps it in "FaceAssure Demo.app".
#
# Why a bundle: macOS only shows the camera prompt (and keeps the permission) for an app whose Info.plist has
# NSCameraUsageDescription. A bare `cargo run` binary has none, so the camera is denied or the process is killed.
#
#   ./scripts/bundle-macos.sh        # -> target/bundle/FaceAssure Demo.app
#   open "target/bundle/FaceAssure Demo.app"
set -euo pipefail

cd "$(dirname "$0")/.."

APP_NAME="FaceAssure Demo"
BIN_NAME="faceassure-demo"
BUNDLE_ID="com.privately.faceassure.demo"
OUT="target/bundle/${APP_NAME}.app"

cargo build --release

rm -rf "$OUT"
mkdir -p "$OUT/Contents/MacOS"
# Honors CARGO_TARGET_DIR / .cargo/config.toml instead of assuming ./target.
TARGET_DIR="$(cargo metadata --format-version 1 --no-deps | python3 -c 'import sys,json;print(json.load(sys.stdin)["target_directory"])')"
cp "${TARGET_DIR}/release/${BIN_NAME}" "$OUT/Contents/MacOS/${BIN_NAME}"

cat > "$OUT/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>${APP_NAME}</string>
  <key>CFBundleDisplayName</key><string>${APP_NAME}</string>
  <key>CFBundleIdentifier</key><string>${BUNDLE_ID}</string>
  <key>CFBundleExecutable</key><string>${BIN_NAME}</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSCameraUsageDescription</key>
  <string>FaceAssure uses the camera to estimate your age.</string>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsLocalNetworking</key><true/>
  </dict>
</dict>
</plist>
PLIST

# Ad-hoc signature: enough to run locally (camera permission is tied to the signing identity).
codesign --force --deep --sign - "$OUT"

echo "Built: $OUT"
echo "Run:   open \"$OUT\"                      (backend: http://localhost:3000)"
echo "       open --env FACEASSURE_BACKEND_URL=http://... \"$OUT\"   (other backend)"
