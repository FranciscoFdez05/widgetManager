#!/usr/bin/env bash
# Escribe la descripcion de una version para GitHub: su seccion de
# CHANGELOG.md seguida de las instrucciones de .github/release-install.md.
#
# Uso: scripts/releaseNotes.sh X.Y.Z
set -euo pipefail

VERSION="${1:?Uso: $0 X.Y.Z}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

changes="$(tr -d '\r' < "$ROOT/CHANGELOG.md" | awk -v heading="## $VERSION - " '
    index($0, heading) == 1 { found = 1; next }
    /^## / { found = 0 }
    found')"
if [ -z "$changes" ]; then
    echo "CHANGELOG.md no tiene cambios para la version $VERSION" >&2
    exit 1
fi
printf '%s\n\n' "$changes" | sed '/./,$!d'
tr -d '\r' < "$ROOT/.github/release-install.md" | sed "s/@VERSION@/$VERSION/g"
