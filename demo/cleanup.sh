#!/usr/bin/env bash
set -euo pipefail

if [[ $# -gt 1 || ( $# -eq 1 && ${1:-} != --dry-run ) ]]; then
  echo "Usage: $0 [--dry-run]" >&2
  exit 2
fi

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
node recordings.mjs all --clean "$@"
node screenshots.mjs all --clean "$@"
node video.mjs all --clean "$@"
