# widgetManager

Extension de GNOME Shell para Ubuntu que coloca widgets en el escritorio
sobre una rejilla configurable y permite personalizar la barra superior y
el Ubuntu Dock desde una sola ventana de preferencias.

Inspirada en el estilo visual de [Gridgets](https://github.com/rebatnaath/gridgets);
el codigo es propio.

## Compatibilidad

| Ubuntu | GNOME Shell |
|---|---|
| 24.04 LTS | 46 |
| 24.10 | 47 |
| 25.04 | 48 |
| 25.10 | 49 |
| 26.04 LTS | 50 |

Declara soporte para GNOME 45 a 50. Las versiones anteriores a GNOME 45
(Ubuntu 22.04 y previas) usan otro sistema de modulos y no son compatibles.

## Funcionalidades

- **Widgets** (11). Fuera del modo edicion son interactivos: al pulsar la tarjeta abren su aplicacion y los botones internos funcionan.

  | Widget | Que muestra | Al pulsar |
  |---|---|---|
  | Reloj | Hora y fecha, segundos opcionales | Abre GNOME Relojes |
  | Calendario | Mes actual con hoy y fines de semana resaltados | Abre GNOME Calendario |
  | Notas rapidas | Texto libre y numero de palabras | Lapiz: editor de la nota |
  | Monitor del sistema | CPU, RAM y disco | Abre el Monitor del sistema |
  | Multimedia | Caratula, titulo, artista y progreso de cualquier reproductor MPRIS (Spotify, Firefox, VLC...) | Botones anterior, reproducir/pausar y siguiente; la tarjeta trae el reproductor al frente |
  | Tiempo | Temperatura, estado, maxima/minima y prevision por horas (Open-Meteo) | Abre GNOME Tiempo |
  | Sol y luna | Proxima salida o puesta del sol con cuenta atras y fase lunar (calculo local) | - |
  | Noticias (RSS) | Ultimas entradas de varios feeds RSS o Atom | Cada noticia se abre en el navegador |
  | Contribuciones GitHub | Total del ultimo ano, rachas y mapa de calor | Abre el perfil |
  | Pomodoro | Temporizador de trabajo y descansos con notificacion | Inicia o pausa; boton para reiniciar la fase |
  | Reloj mundial | Hora en varias zonas horarias con indicador de dia +1/-1 | Abre GNOME Relojes |

  Cada widget se configura en Preferencias > Widgets (ciudad, feeds, usuario, zonas, duraciones, aplicacion a abrir...).
- **Rejilla**: tamano de celda, separacion y margen configurables; los widgets se ajustan a la celda al soltarlos y nunca se solapan.
- **Modo edicion** (`Super+Alt+W` o desde preferencias):
  - arrastrar para mover y esquina inferior derecha para redimensionar;
  - menu de cada widget: tamanos predefinidos (2x2, 4x2, 4x4, 6x2, 2x4, 6x4), alinear la fila o la columna con ese widget (arriba, centro, abajo / izquierda, centro, derecha), igualar altura o anchura, eliminar.
- **Organizar** (preferencias): auto-ordenar, compactar hacia arriba y alinear todas las filas.
- **Perfiles de disposicion**: guardar la disposicion actual con un nombre, cargarla o borrarla, y exportarla o importarla en JSON.
- **Apariencia**: color, opacidad, radio y tipografia comunes, y estilo propio (opacidad y radio) por widget.
- **Barra superior**:
  - estilo pegada arriba o en bloque flotante (separacion con los bordes, radio, borde y sombra) y altura;
  - color y opacidad, con transparencia dinamica opcional: otra opacidad cuando una ventana toca la barra (por ejemplo, al maximizar);
  - mostrar u ocultar Actividades, reloj y ajustes rapidos, y posicion del reloj.
- **Menu de aplicaciones** (inspirado en ArcMenu, codigo propio): boton en la barra superior con tres disenos:
  - clasico: categorias a la izquierda y aplicaciones a la derecha;
  - rejilla: favoritos anclados, mas usadas y lista completa;
  - compacto: una sola lista.
  
  Incluye buscador (sin distinguir tildes), accesos a Archivos, Ajustes y Terminal, y botones para bloquear, cerrar sesion, suspender, reiniciar y apagar. Se puede configurar la posicion, el icono (del tema o una imagen), el texto, el tamano, las columnas, el tamano de los iconos, el color, la opacidad y el radio. Atajo: `Super+Alt+Espacio`.
- **Dock**: edita los ajustes del propio Ubuntu Dock:
  - estilo pegado al borde o en bloque, posicion, tamano de iconos y longitud;
  - ocultacion automatica e inteligente, retardos, presion y animacion;
  - transparencia fija o dinamica (opacidad minima y maxima), color, esquinas, indicadores y retroiluminacion;
  - acciones de clic y rueda, vista previa y aislamiento por espacio de trabajo o monitor.
  - extras que el Ubuntu Dock no trae y aplica la propia extension: separacion del borde (con el estilo "en bloque" queda un dock flotante) e icono propio para el boton de mostrar aplicaciones (nombre de icono del tema o una imagen).
  
  Solo aparecen las opciones que existen en la version instalada.

Todo esta incluido en la extension: no hace falta instalar ArcMenu, Dash to Panel ni otras extensiones (el dock es el Ubuntu Dock que ya trae Ubuntu).

## Instalacion

Requisitos: `gnome-shell` y `glib-compile-schemas` (paquete `libglib2.0-bin`, instalado por defecto en Ubuntu).

### Paso a paso

1. Comprobar la version de GNOME Shell (debe estar entre 45 y 50):

   ```bash
   gnome-shell --version
   ```

2. Instalar las dependencias (`git` para clonar; `libglib2.0-bin` y `gnome-shell-extension-prefs` normalmente ya vienen con Ubuntu):

   ```bash
   sudo apt update
   sudo apt install git libglib2.0-bin gnome-shell-extension-prefs
   ```

3. Clonar el repositorio y entrar en la carpeta:

   ```bash
   git clone https://github.com/FranciscoFdez05/widgetManager.git
   cd widgetManager
   ```

4. Instalar la extension para el usuario actual. El script copia los archivos a `~/.local/share/gnome-shell/extensions/widget-manager@francisco` y compila el esquema de GSettings; no necesita `sudo`:

   ```bash
   bash scripts/install.sh
   ```

5. Cerrar sesion y volver a entrar para que GNOME Shell detecte la extension. En Wayland (el valor por defecto en Ubuntu) no se puede reiniciar la shell sin cerrar sesion; en una sesion Xorg basta con `Alt+F2`, escribir `r` y pulsar Intro.

6. Comprobar que GNOME la reconoce:

   ```bash
   gnome-extensions list | grep widget-manager
   ```

7. Activarla:

   ```bash
   gnome-extensions enable widget-manager@francisco
   ```

8. Comprobar que esta activa (debe mostrar `State: ACTIVE` o `State: ENABLED`, segun la version de GNOME):

   ```bash
   gnome-extensions info widget-manager@francisco
   ```

9. Abrir las preferencias para anadir widgets y configurar la barra y el dock:

   ```bash
   gnome-extensions prefs widget-manager@francisco
   ```

10. Pulsar `Super+Alt+W` para entrar en el modo edicion y colocar los widgets.

### Actualizar

```bash
cd widgetManager
git pull
bash scripts/install.sh
```

Despues, cerrar sesion y volver a entrar para cargar la nueva version.

### Desinstalar

```bash
bash scripts/install.sh uninstall
```

La configuracion guardada en GSettings se conserva. Para borrarla tambien:

```bash
dconf reset -f /org/gnome/shell/extensions/widget-manager/
```

### Si no aparece o no se activa

- Comprobar que las extensiones de usuario no estan desactivadas (debe devolver `false`):

  ```bash
  gsettings get org.gnome.shell disable-user-extensions
  gsettings set org.gnome.shell disable-user-extensions false   # si devuelve true
  ```

- Ver los errores de la extension en el registro de GNOME Shell:

  ```bash
  journalctl -f -o cat /usr/bin/gnome-shell | grep widget-manager
  ```

### Empaquetar

```bash
bash scripts/install.sh pack    # genera dist/widget-manager@francisco.shell-extension.zip
```

## Configuracion

Todo se guarda en GSettings bajo `/org/gnome/shell/extensions/widget-manager/`.
No hay variables de entorno.

| Clave | Descripcion |
|---|---|
| `layout` | Disposicion de los widgets en JSON (posicion, tamano, configuracion y estilo de cada uno) |
| `profiles` | Perfiles de disposicion guardados, en JSON `{nombre: disposicion}` |
| `edit-mode`, `show-grid` | Modo edicion y rejilla visible |
| `cell-size`, `cell-gap`, `grid-margin`, `monitor-index` | Geometria de la rejilla |
| `card-color`, `card-opacity`, `foreground-color`, `accent-color`, `corner-radius`, `font-family` | Tema de las tarjetas |
| `clock-24h`, `calendar-first-day` | Formato |
| `topbar-*` | Barra superior: estilo (`topbar-style`), altura, bloque flotante, fondo y transparencia dinamica, elementos visibles |
| `appmenu-*` | Menu de aplicaciones: diseno, posicion, boton, tamano, apariencia y contenido |
| `toggle-edit-mode` | Atajo del modo edicion |
| `appmenu-toggle` | Atajo del menu de aplicaciones |

Copia de seguridad y restauracion de toda la configuracion:

```bash
dconf dump /org/gnome/shell/extensions/widget-manager/ > widget-manager.conf
dconf load /org/gnome/shell/extensions/widget-manager/ < widget-manager.conf
```

Cambiar el atajo:

```bash
gsettings --schemadir ~/.local/share/gnome-shell/extensions/widget-manager@francisco/schemas \
  set org.gnome.shell.extensions.widget-manager toggle-edit-mode "['<Super><Alt>e']"
```

Los ajustes del dock se guardan en el esquema del propio dock
(`org.gnome.shell.extensions.dash-to-dock`) y se mantienen aunque se
desactive esta extension.

La separacion del borde (`dock-margin`) y el icono del boton de
aplicaciones (`dock-show-apps-icon`) son claves de esta extension: se
aplican con una hoja de estilos que se genera en
`~/.cache/widget-manager/dock.css` y desaparecen al desactivarla.

## Desarrollo

Estructura:

```
extension.js        ciclo de vida de la extension
prefs.js            ventana de preferencias (libadwaita)
core/               logica pura sin dependencias de GNOME: rejilla, disposicion, acciones, tema
shell/              integracion con GNOME Shell: capa del escritorio, marcos, barra superior
shell/appMenu/      menu de aplicaciones: catalogo, boton, disenos y piezas visuales
widgets/            un modulo por widget y la factory que los crea
prefs/              paginas de preferencias y adaptador del Ubuntu Dock
schemas/            esquema de GSettings
tests/              tests de core/ con el runner de Node
```

Tests y comprobacion de sintaxis (Node 20 o superior, sin dependencias):

```bash
npm test
npm run check
```

Probar sin cerrar sesion, en una shell anidada:

```bash
# GNOME 49 y 50 (requiere el paquete mutter-dev-bin)
dbus-run-session gnome-shell --devkit --wayland
# GNOME 45 a 48
dbus-run-session -- gnome-shell --nested --wayland
```

Registro de errores: `journalctl -f -o cat /usr/bin/gnome-shell | grep widget-manager`.

Para anadir un widget nuevo: crear la clase en `widgets/` heredando de
`BaseWidget`, registrarla en `widgets/index.js` y anadir su entrada en
`core/widgetCatalog.js`.

## Limitaciones conocidas

- La capa de widgets usa `Main.layoutManager._backgroundGroup`, una API privada de GNOME Shell. Es la unica capa situada entre el fondo y las ventanas, pero puede cambiar en futuras versiones.
- Los iconos del escritorio de Ubuntu (extension *Desktop Icons NG*) se dibujan en una ventana transparente que puede quedar por encima de los widgets y capturar sus clics. Pendiente de comprobar en 26.04.
- Si otra extension modifica la barra superior (Just Perfection, Blur my Shell), sus ajustes pueden pisarse con los de esta.
- El Ubuntu Dock no tiene ajustes para separarlo del borde ni para cambiar el icono del lanzador: la extension lo hace con CSS sobre los selectores internos del dock (`#dashtodockContainer`, `#dash`, `.show-apps-icon`), que podrian cambiar en futuras versiones del dock. Con el estilo "pegado al borde" la separacion deja una franja vacia. Un icono del tema elegido para el lanzador se muestra con sus colores originales, sin adaptarse al color del tema.
- La transparencia dinamica de la barra se recalcula con los eventos de ventana (maximizar, mover, cambiar de espacio de trabajo); mientras se arrastra una ventana se actualiza al soltarla.
- El atajo por defecto del menu es `Super+Alt+Espacio` porque `Super+Espacio` ya cambia la fuente de entrada en GNOME.
- Servicios externos que usan los widgets (todos sin clave ni cuenta, con timeout de 15 s y cache en memoria): Open-Meteo para el tiempo y para convertir ciudades en coordenadas, los feeds RSS que configures, `github.com` para las contribuciones y las caratulas remotas de los reproductores. No se envia ningun dato personal salvo lo que tu configures (ciudad, usuario de GitHub).
- El widget de GitHub lee la pagina publica del calendario de contribuciones, que no es una API documentada: si GitHub cambia su HTML, el widget mostrara "Sin datos" hasta que se adapte el parser.
- La calculadora solar tiene una precision de un par de minutos; la fase lunar, de unas horas.

## Licencia

GPL-3.0-or-later.
