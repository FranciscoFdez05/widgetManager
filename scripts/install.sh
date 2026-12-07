#!/usr/bin/env bash
# Instala, empaqueta o desinstala la extension para el usuario actual.
#
# Uso: scripts/install.sh [install|pack|uninstall]
set -euo pipefail

UUID="widget-manager@francisco"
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
    echo "Instalada en $DEST"
    echo "Cierra sesion y vuelve a entrar, y despues: gnome-extensions enable $UUID"
}

pack_extension() {
    require gnome-extensions "paquete gnome-shell"
    mkdir -p -- "$ROOT/dist"
    gnome-extensions pack "$ROOT" --force --out-dir="$ROOT/dist" \
        --extra-source=core --extra-source=shell --extra-source=widgets --extra-source=prefs
    echo "Paquete creado en $ROOT/dist"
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
    uninstall) uninstall_extension ;;
    *) echo "Uso: $0 [install|pack|uninstall]" >&2; exit 2 ;;
esac
