#!/usr/bin/env bash
# Instala el paquete en un GNOME Shell sin pantalla y con una carpeta
# personal temporal, y comprueba que se activa con un widget de cada tipo.
# No toca la configuracion ni las extensiones del usuario.
#
# Uso: scripts/smokeTest.sh paquete.zip   (necesita gnome-shell y Node.js)
set -euo pipefail

UUID="widget-manager@francisco"
SCHEMA="org.gnome.shell.extensions.widget-manager"
SETTLE_SECONDS=10
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ "${1:-}" != "--session" ]; then
    PACKAGE="$(realpath "${1:?Uso: $0 paquete.zip}")"
    SANDBOX="$(mktemp -d)"
    trap 'rm -rf -- "$SANDBOX"' EXIT
    mkdir -m 700 "$SANDBOX/run"
    # WAYLAND_DISPLAY se fija antes de crear el bus para que lo reciban las
    # preferencias, que arrancan por D-Bus.
    env -u DISPLAY HOME="$SANDBOX" XDG_RUNTIME_DIR="$SANDBOX/run" XDG_CONFIG_HOME="$SANDBOX/.config" \
        XDG_DATA_HOME="$SANDBOX/.local/share" XDG_CACHE_HOME="$SANDBOX/.cache" \
        GSETTINGS_BACKEND=keyfile WAYLAND_DISPLAY=wm-smoke LANG=C.UTF-8 \
        dbus-run-session -- bash "${BASH_SOURCE[0]}" --session "$PACKAGE" 2>&1 | tee "$SANDBOX/log"
    # Los errores de un widget no impiden activar la extension: solo se ven aqui.
    if grep -E 'JS ERROR|Failed to set text|\[widget-manager\]' "$SANDBOX/log" | grep -v 'Gio.IOErrorEnum'; then
        echo "La extension ha registrado errores" >&2
        exit 1
    fi
    echo "Prueba superada"
    exit 0
fi

EXTENSION_DIR="$XDG_DATA_HOME/gnome-shell/extensions/$UUID"
gnome-extensions install --force "$2"
layout="$(node --input-type=module -e '
    const {WIDGET_TYPES} = await import(`${process.argv[1]}/core/widgetCatalog.js`);
    const {createWidgetEntry, serializeLayout} = await import(`${process.argv[1]}/core/layoutModel.js`);
    const widgets = WIDGET_TYPES.map(({type}, index) =>
        createWidgetEntry(type, {col: (index % 5) * 6, row: Math.floor(index / 5) * 5}, () => type));
    Object.assign(widgets.find(({type}) => type === "command").config, {enabled: true, command: "echo hola"});
    console.log(serializeLayout({widgets}));
' "file://$ROOT")"
ours() { gsettings --schemadir "$EXTENSION_DIR/schemas" "$@"; }
ours set "$SCHEMA" layout "$layout"
gsettings set org.gnome.shell disable-user-extensions false
gsettings set org.gnome.shell enabled-extensions "['$UUID']"

gnome-shell --headless --wayland --no-x11 --wayland-display wm-smoke \
    --virtual-monitor 1920x1080 --virtual-monitor 1280x720 &
shellPid=$!
trap 'kill "$shellPid" 2>/dev/null || true; wait "$shellPid" 2>/dev/null || true' EXIT

state=""
for _ in $(seq 60); do
    state="$(gnome-extensions info "$UUID" 2>/dev/null || true)"
    grep -qE 'State: (ACTIVE|ENABLED|ERROR)' <<< "$state" && break
    sleep 1
done
echo "$state"
grep -qE 'State: (ACTIVE|ENABLED)' <<< "$state"

ours set "$SCHEMA" edit-mode true
ours set "$SCHEMA" theme-mode auto
sleep 2
ours set "$SCHEMA" edit-mode false
gnome-extensions prefs "$UUID"
sleep "$SETTLE_SECONDS"
gnome-extensions disable "$UUID"
sleep 2
kill -0 "$shellPid"
