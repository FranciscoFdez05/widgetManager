#!/usr/bin/env bash
# Instala, empaqueta o desinstala la extension para el usuario actual.
#
# Uso: scripts/install.sh [install|update|pack|uninstall]
set -euo pipefail

UUID="widget-manager@francisco"
REPO_URL="https://github.com/FranciscoFdez05/widgetManager.git"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID"
RUNTIME_FILES=(metadata.json extension.js prefs.js stylesheet.css)
RUNTIME_DIRS=(core shell widgets prefs schemas)

require() {
    command -v "$1" >/dev/null 2>&1 || { echo "Falta el comando '$1' ($2)" >&2; exit 1; }
}

install_extension() {
    require glib-compile-schemas "paquete libglib2.0-bin"
    # Solo se borra la carpeta de esta extension, nunca la de extensiones entera.
    rm -rf -- "$DEST"
    mkdir -p -- "$DEST"
    cp -- "${RUNTIME_FILES[@]/#/$ROOT/}" "$DEST/"
    for dir in "${RUNTIME_DIRS[@]}"; do
        cp -r -- "$ROOT/$dir" "$DEST/"
    done
    # El esquema se compila en la copia instalada para no dejar ficheros
    # generados en el repositorio.
    glib-compile-schemas --strict "$DEST/schemas"
    # Las preferencias leen esta ruta para actualizar desde el clon.
    if command -v git >/dev/null 2>&1 && git -C "$ROOT" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
        printf '%s\n' "$ROOT" > "$DEST/repo-path"
    fi
    echo "Instalada en $DEST ($(current_version))"
    echo "Cierra sesion y vuelve a entrar, y despues: gnome-extensions enable $UUID"
}

pack_extension() {
    require gnome-extensions "paquete gnome-shell"
    mkdir -p -- "$ROOT/dist"
    gnome-extensions pack "$ROOT" --force --out-dir="$ROOT/dist" \
        --extra-source=core --extra-source=shell --extra-source=widgets --extra-source=prefs
    echo "Paquete creado en $ROOT/dist"
}

current_version() {
    sed -n 's/.*"version-name": *"\([^"]*\)".*/\1/p' "$ROOT/metadata.json"
}

update_extension() {
    require git "paquete git"
    if ! git -C "$ROOT" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
        echo "$ROOT no es un clon de git. Clona el repositorio con:" >&2
        echo "  git clone $REPO_URL" >&2
        exit 1
    fi
    # Con cambios locales el pull podria fallar a medias o mezclarlos con la
    # version nueva; se aborta para que el usuario decida que hacer con ellos.
    if [ -n "$(git -C "$ROOT" status --porcelain --untracked-files=no)" ]; then
        echo "Hay cambios locales en $ROOT. Guardalos (git stash) o descartalos antes de actualizar." >&2
        exit 1
    fi
    if ! git -C "$ROOT" rev-parse --abbrev-ref '@{upstream}' >/dev/null 2>&1; then
        echo "La rama actual no sigue a ninguna rama remota. Cambia a main: git -C \"$ROOT\" checkout main" >&2
        exit 1
    fi

    local oldCommit oldVersion
    oldCommit="$(git -C "$ROOT" rev-parse HEAD)"
    oldVersion="$(current_version)"
    git -C "$ROOT" pull --ff-only
    if [ "$oldCommit" = "$(git -C "$ROOT" rev-parse HEAD)" ] && [ "${FORCE_REINSTALL:-0}" != "1" ]; then
        echo "Ya tienes la ultima version ($oldVersion). Para reinstalar igualmente: FORCE_REINSTALL=1 $0 update"
        exit 0
    fi
    echo "Cambios descargados ($oldVersion -> $(current_version)):"
    git -C "$ROOT" log --oneline --no-decorate "$oldCommit..HEAD"
    # El pull puede haber cambiado este mismo script y bash lo lee mientras se
    # ejecuta: se instala con la copia nueva en un proceso limpio.
    exec bash "$ROOT/scripts/install.sh" install
}

uninstall_extension() {
    if command -v gnome-extensions >/dev/null 2>&1; then
        gnome-extensions disable "$UUID" 2>/dev/null || true
    fi
    rm -rf -- "$DEST"
    echo "Desinstalada"
}

case "${1:-install}" in
    install) install_extension ;;
    pack) pack_extension ;;
    update) update_extension ;;
    uninstall) uninstall_extension ;;
    *) echo "Uso: $0 [install|update|pack|uninstall]" >&2; exit 2 ;;
esac
