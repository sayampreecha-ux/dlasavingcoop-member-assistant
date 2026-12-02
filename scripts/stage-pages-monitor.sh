#!/usr/bin/env bash
set -euo pipefail

target=${1:?Provide the Pages output directory}
path=data/official-source-monitor.json
git fetch --no-tags --depth=1 origin refs/heads/official-source-monitor
snapshot=$(git rev-parse FETCH_HEAD)
mkdir -p "$target/data"
git show "$snapshot:$path" > "$target/$path"
echo "Pages monitor snapshot: $snapshot ($(git rev-parse "$snapshot:$path"))"
