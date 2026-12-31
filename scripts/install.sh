#!/usr/bin/env bash
# Instala, empaqueta o desinstala la extension para el usuario actual.
#
# Uso: scripts/install.sh [install|update|pack|uninstall]
#      scripts/install.sh deps   instala con apt los paquetes recomendados que falten
#      scripts/install.sh check  comprueba los componentes opcionales sin cambiar nada
set -euo pipefail

UUID="widget-manager@francisco"
REPO_URL="https://github.com/FranciscoFdez05/widgetManager.git"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID"
RUNTIME_FILES=(metadata.json extension.js prefs.js stylesheet.css)
RUNTIME_DIRS=(core shell widgets prefs schemas)
# No son imprescindibles para cargar la extension, pero sin ellos el dock,
# los clics de los widgets de tiempo y calendario o el boton "Actualizar"
# de las preferencias no hacen nada.
RECOMMENDED_PACKAGES=(
    libglib2.0-bin
    gnome-shell-extension-prefs
    gnome-shell-extension-ubuntu-dock
    gnome-weather
    gnome-calendar
    git
)
# Mismos ids .desktop que DEFAULT_APPS en shell/launcher.js.
WEATHER_APP_IDS=(org.gnome.Weather.desktop gnome-weather.desktop)
CALENDAR_APP_IDS=(org.gnome.Calendar.desktop gnome-calendar.desktop org.gnome.Evolution.desktop)
# Mismos esquemas que WEATHER_SCHEMAS en shell/systemLocation.js.
WEATHER_SCHEMAS=(org.gnome.shell.weather org.gnome.Weather)
NOTICE_COUNT=0

require() {
    command -v "$1" >/dev/null 2>&1 || { echo "Falta el comando '$1' ($2)" >&2; exit 1; }
}

notice() {
    echo "  - $*"
    NOTICE_COUNT=$((NOTICE_COUNT + 1))
}

package_installed() {
    [ "$(dpkg-query -W -f='${Status}' "$1" 2>/dev/null)" = "install ok installed" ]
}

# Busca el .desktop en las mismas carpetas que usa GNOME, incluidas las de
# flatpak y snap, para no pedir el paquete deb si la app ya esta instalada
# por otra via.
has_desktop_file() {
    local dataDirs dir appId
    IFS=: read -ra dataDirs <<< "${XDG_DATA_HOME:-$HOME/.local/share}:${XDG_DATA_DIRS:-/usr/local/share:/usr/share}:$HOME/.local/share/flatpak/exports/share:/var/lib/flatpak/exports/share:/var/lib/snapd/desktop"
    for dir in "${dataDirs[@]}"; do
        for appId in "$@"; do
            [ -f "$dir/applications/$appId" ] && return 0
        done
    done
    return 1
}

extension_installed() {
    [ -d "/usr/share/gnome-shell/extensions/$1" ] || [ -d "${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$1" ]
}

gsettings_list_contains() {
    # Se lee entero antes de buscar: con pipefail, grep -q en una tuberia
    # puede cortar a gsettings y dar un falso negativo.
    local value
    value="$(gsettings get org.gnome.shell "$1" 2>/dev/null)" || return 1
    [[ "$value" == *"'$2'"* ]]
}

# El Ubuntu Dock lo activa la sesion de Ubuntu, asi que esta activo salvo
# que aparezca en disabled-extensions; Dash to Dock, instalado por el
# usuario, solo lo esta si figura en enabled-extensions.
dock_status() {
    if extension_installed ubuntu-dock@ubuntu.com && ! gsettings_list_contains disabled-extensions ubuntu-dock@ubuntu.com; then
        echo active
    elif extension_installed dash-to-dock@micxgx.gmail.com && gsettings_list_contains enabled-extensions dash-to-dock@micxgx.gmail.com; then
        echo active
    elif extension_installed ubuntu-dock@ubuntu.com; then
        echo "disabled ubuntu-dock@ubuntu.com"
    elif extension_installed dash-to-dock@micxgx.gmail.com; then
        echo "disabled dash-to-dock@micxgx.gmail.com"
    else
        echo missing
    fi
}

weather_location_set() {
    local schema value
    for schema in "${WEATHER_SCHEMAS[@]}"; do
        value="$(gsettings get "$schema" locations 2>/dev/null)" || continue
        [ "$value" != "@av []" ] && return 0
    done
    return 1
}

check_optional() {
    NOTICE_COUNT=0
    echo "Componentes opcionales:"
    if command -v gsettings >/dev/null 2>&1; then
        local dockState
        dockState="$(dock_status)"
        case "$dockState" in
            disabled\ *) notice "El dock esta desactivado: gnome-extensions enable ${dockState#disabled }" ;;
            missing) notice "No hay Ubuntu Dock ni Dash to Dock; la pagina Dock y los indicadores junto al dock no funcionaran (sudo apt install gnome-shell-extension-ubuntu-dock)" ;;
        esac
        if ! weather_location_set; then
            notice "GNOME Tiempo no tiene ninguna ubicacion; el indicador del tiempo usara la zona horaria. Abre Tiempo y anade tu ciudad"
        fi
    else
        notice "No se encuentra gsettings; no se puede comprobar el dock ni la ubicacion del tiempo"
    fi
    has_desktop_file "${WEATHER_APP_IDS[@]}" \
        || notice "Falta GNOME Tiempo; el widget del tiempo abrira la prevision en el navegador (sudo apt install gnome-weather)"
    has_desktop_file "${CALENDAR_APP_IDS[@]}" \
        || notice "Falta GNOME Calendario; el widget de calendario no abrira nada al pulsarlo (sudo apt install gnome-calendar)"
    command -v git >/dev/null 2>&1 \
        || notice "Falta git; el boton Actualizar de las preferencias no funcionara (sudo apt install git)"
    if [ "$NOTICE_COUNT" -eq 0 ]; then
        echo "  Todo correcto"
    else
        echo "  Para instalar los paquetes que faltan: bash $ROOT/scripts/install.sh deps"
    fi
    echo "  El widget multimedia necesita un reproductor con MPRIS (Rhythmbox, Spotify, Firefox, VLC...)"
}

install_dependencies() {
    require apt-get "solo hay instalacion automatica en Ubuntu y Debian"
    require dpkg-query "paquete dpkg"
    local package
    local missingPackages=() unavailablePackages=()
    for package in "${RECOMMENDED_PACKAGES[@]}"; do
        package_installed "$package" && continue
        if apt-cache show "$package" >/dev/null 2>&1; then
            missingPackages+=("$package")
        else
            unavailablePackages+=("$package")
        fi
    done
    if [ "${#unavailablePackages[@]}" -gt 0 ]; then
        echo "No estan en los repositorios (prueba antes 'sudo apt update'): ${unavailablePackages[*]}" >&2
    fi
    if [ "${#missingPackages[@]}" -eq 0 ]; then
        echo "Los paquetes recomendados ya estan instalados"
    else
        echo "Se instalaran: ${missingPackages[*]}"
        # Sin -y: apt muestra lo que va a instalar y pide confirmacion.
        sudo apt-get install -- "${missingPackages[@]}"
    fi
    check_optional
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
    check_optional
    echo "Cierra sesion y vuelve a entrar, y despues: gnome-extensions enable $UUID"
}

pack_extension() {
    require gnome-extensions "paquete gnome-shell"
    mkdir -p -- "$ROOT/dist"
    gnome-extensions pack "$ROOT" --force --out-dir="$ROOT/dist" \
        --extra-source=core --extra-source=shell --extra-source=widgets --extra-source=prefs \
        --extra-source=LICENSE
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
    deps) install_dependencies ;;
    check) check_optional ;;
    *) echo "Uso: $0 [install|update|pack|uninstall|deps|check]" >&2; exit 2 ;;
esac
