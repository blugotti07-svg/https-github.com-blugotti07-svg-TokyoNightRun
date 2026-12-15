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
if [[ ! -f "$SCRIPT_DIR/Content/Maps/TNR_Tokyo_WP.umap" ]]; then echo "ERROR: Authored playable map Content/Maps/TNR_Tokyo_WP.umap is required." >&2; exit 4; fi
if ! command -v xcodebuild >/dev/null 2>&1; then echo "ERROR: Xcode command-line tools are required for native iOS packaging." >&2; exit 5; fi
mkdir -p "$OUTPUT"
"$UAT" BuildCookRun -project="$PROJECT" -noP4 -platform=IOS -clientconfig="$CONFIG" -build -cook -stage -pak -package -archive -archivedirectory="$OUTPUT" -utf8output
echo "iOS archive staged at: $OUTPUT"
echo "Complete signing/provisioning in Xcode, then install and test on physical iPhone/iPad hardware."
