#!/bin/sh
set -eu
cd "$(dirname "$0")"
export PEER_URL="${PEER_URL:-http://127.0.0.1:8788/opportunity_board}"
node create-network.mjs
for folder in dist ../campusrelay-peer/dist; do
 node tools/scripts/build_network.mjs "$folder"/*.hocon --manifest "$folder/agent-manifest.json"
 node tools/scripts/build_network.mjs "$folder"/*.hocon --manifest "$folder/agent-manifest.json" --check
done
