#!/bin/sh
set -eu
cd "$(dirname "$0")"
export PEER_URL="${PEER_URL:-http://127.0.0.1:8788/opportunity_board}"
node create-network.mjs
node tools/scripts/build_network.mjs dist/*.hocon --manifest dist/agent-manifest.json --runtime dist/runtime
node tools/scripts/build_network.mjs dist/*.hocon --manifest dist/agent-manifest.json --runtime dist/runtime --check
peer_dir=../campusrelay-peer/dist
if [ -d "$peer_dir" ] && [ -f "$peer_dir/agent-manifest.json" ]; then
 peer_runtime="$peer_dir/runtime"
 if [ ! -d "$peer_runtime" ]; then
  peer_runtime=dist/runtime
 fi
 node tools/scripts/build_network.mjs "$peer_dir"/*.hocon --manifest "$peer_dir/agent-manifest.json" --runtime "$peer_runtime"
 node tools/scripts/build_network.mjs "$peer_dir"/*.hocon --manifest "$peer_dir/agent-manifest.json" --runtime "$peer_runtime" --check
else
 echo "Skipping $peer_dir (sibling peer repo not present in this environment)."
fi
