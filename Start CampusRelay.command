#!/bin/zsh
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0])>=22?0:1)'; then
 echo 'Install Node.js 22 or newer, then reopen this launcher.'
 exit 1
fi
if [[ -f .env ]]; then
 chmod 600 .env
 exec node --env-file=.env server.mjs --open
fi
exec node server.mjs --open
