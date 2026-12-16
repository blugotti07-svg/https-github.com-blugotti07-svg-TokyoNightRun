#!/bin/bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT="$SCRIPT_DIR/TokyoNightRunUE.uproject"
CONFIG="\${1:-Development}"
OUTPUT="$SCRIPT_DIR/Builds/iOS/$CONFIG"
UE_ROOT="\${UE_ROOT:-/Users/Shared/Epic Games/UE_5.7}"
UAT="$UE_ROOT/Engine/Build/BatchFiles/RunUAT.sh"
if [[ "$CONFIG" != "Development" && "$CONFIG" != "Shipping" ]]; then echo "Usage: $0 [Development|Shipping]" >&2; exit 2; fi
if [[ ! -f "$PROJECT" ]]; then echo "ERROR: Unreal project not found: $PROJECT" >&2; exit 2; fi
if [[ ! -x "$UAT" ]]; then echo "ERROR: Unreal Engine 5.7 UAT not found: $UAT" >&2; echo "Set UE_ROOT to the UE 5.7 installation on this Mac." >&2; exit 3; fi
if [[ "$(uname -s)" != "Darwin" ]]; then echo "ERROR: Native iOS packaging must run on macOS with Xcode." >&2; exit 5; fi
if [[ ! -f "$SCRIPT_DIR/Content/Maps/TNR_Tokyo_WP.umap" ]]; then echo "ERROR: Authored playable map Content/Maps/TNR_Tokyo_WP.umap is required." >&2; exit 4; fi
if ! command -v xcodebuild >/dev/null 2>&1 || ! command -v xcrun >/dev/null 2>&1; then echo "ERROR: Full Xcode and its command-line tools are required for native iOS packaging." >&2; exit 5; fi
if ! xcodebuild -version >/dev/null 2>&1; then echo "ERROR: Xcode is not selected or has not completed first-launch setup." >&2; exit 5; fi
if ! xcrun --sdk iphoneos --show-sdk-version >/dev/null 2>&1; then echo "ERROR: The iOS device SDK is not installed in the selected Xcode." >&2; exit 5; fi
if ! security find-identity -v -p codesigning | grep -Eq 'Apple (Development|Distribution):'; then echo "ERROR: Install a valid Apple Development or Distribution signing identity in the login keychain." >&2; exit 6; fi
PROFILE_DIR="$HOME/Library/MobileDevice/Provisioning Profiles"
if [[ ! -d "$PROFILE_DIR" ]] || ! find "$PROFILE_DIR" -maxdepth 1 -type f -name '*.mobileprovision' -print -quit | grep -q .; then echo "ERROR: Install an iOS provisioning profile for the app bundle identifier." >&2; exit 6; fi
mkdir -p "$OUTPUT"
"$UAT" BuildCookRun -project="$PROJECT" -noP4 -platform=IOS -clientconfig="$CONFIG" -build -cook -stage -pak -package -archive -archivedirectory="$OUTPUT" -utf8output
echo "iOS archive staged at: $OUTPUT"
echo "Complete signing/provisioning in Xcode, then install and test on physical iPhone/iPad hardware."
