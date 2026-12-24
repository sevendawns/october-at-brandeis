#!/bin/sh
set -eu
cd "$(dirname "$0")"
exec node tools/serve.mjs --open
