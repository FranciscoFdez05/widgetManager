# widgetManager

Extension de GNOME Shell para Ubuntu que coloca widgets en el escritorio
sobre una rejilla configurable y permite personalizar la barra superior y
el Ubuntu Dock desde una sola ventana de preferencias.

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
  | Notas rapidas | Texto libre y numero de palabras | Abre el editor de la nota (tambien el lapiz) |
  | Monitor del sistema | CPU, RAM y disco | Abre el Monitor del sistema |
  | Multimedia | Caratula, titulo, artista y progreso de cualquier reproductor MPRIS (Spotify, Firefox, VLC...) | Botones anterior, reproducir/pausar y siguiente; la tarjeta trae el reproductor al frente |
  | Tiempo | Temperatura, estado, maxima/minima y prevision por horas (Open-Meteo) | Abre GNOME Tiempo; si no esta instalado, la prevision de la ciudad en el navegador (yr.no) |
  | Sol y luna | Proxima salida o puesta del sol con cuenta atras y fase lunar (calculo local) | Igual que el widget del tiempo |
  | Noticias (RSS) | Ultimas entradas de varios feeds RSS o Atom | Cada noticia se abre en el navegador |
  | Contribuciones GitHub | Total del ultimo ano, rachas y mapa de calor | Abre el perfil |
  | Pomodoro | Temporizador de trabajo y descansos con notificacion | Inicia o pausa; boton para reiniciar la fase |
  | Reloj mundial | Hora en varias zonas horarias con indicador de dia +1/-1 | Abre GNOME Relojes |

  Cada widget se configura en Preferencias > Widgets (ciudad, feeds, usuario, zonas, duraciones, aplicacion a abrir...).

  Los widgets se adaptan al estado del sistema. Mientras una aplicacion a pantalla completa tapa su monitor (un juego o un video), dejan de leer datos y repintar; se ponen al dia al salir. El Pomodoro sigue contando y avisando igualmente. Al despertar de una suspension se refrescan al momento, sin esperar a que venza su intervalo. Los que descargan datos (tiempo, sol y luna, noticias y GitHub) tambien se refrescan en cuanto vuelve la conexion de red. Las islas junto al dock hacen lo mismo y no leen datos mientras estan ocultas.
- **Modelos**: cada widget tiene varias formas de mostrarse, que se eligen desde su menu en modo edicion o en Preferencias > Widgets, donde cada modelo aparece como un boceto con los colores del tema. Para anadir un widget se abre el desplegable "Anadir widget" (cerrado por defecto), se pulsa el tipo y despues el modelo con el que se quiere anadir; el boton de volver regresa a la lista de tipos:

  | Widget | Modelos |
  |---|---|
  | Reloj | Digital, analogico, minimalista, vertical (horas sobre minutos), binario (digitos en puntos), en palabras ("Son las tres y cuarto") |
  | Calendario | Mes, dia destacado, semana, progreso del ano (dia del ano, semana y barra), proximos dias |
  | Notas rapidas | Nota, lista (cada linea como un punto), destacada (texto grande), posit (fondo de acento), con titular (la primera linea en grande) |
  | Monitor del sistema | Barras, anillos, compacto (solo porcentajes), grafica (historial de CPU y RAM), medidores semicirculares, anillos en vertical (porcentaje dentro del anillo) |
  | Multimedia | Completo, compacto (una fila sin caratula), caratula grande, solo controles, solo texto (titulo, artista y album) |
  | Tiempo | Completo, compacto (icono y temperatura), prevision por horas, detallado (sensacion termica, humedad y viento), minimalista |
  | Sol y luna | Completo, arco solar, compacto, luna (fase dibujada), horario (salida, puesta y duracion del dia) |
  | Noticias (RSS) | Lista, solo titulares, una a una (rota cada 15 s), compacto (titular y antiguedad en una linea), destacada (la ultima en grande) |
  | Contribuciones GitHub | Completo, solo mapa, solo cifras, racha (dias seguidos), ultima semana |
  | Pomodoro | Completo, anillo de progreso, minimalista, barra de progreso, sesiones (un punto por sesion del ciclo) |
  | Reloj mundial | Lista, columnas, relojes analogicos, principal (la primera zona en grande), dia y noche (icono de sol o luna; de 7:00 a 20:00 es de dia) |

- **Tarjeta** por widget: normal (con fondo), transparente (sin fondo, el texto lleva sombra) o contorno (solo borde).
- **Colocacion** (Preferencias > Widgets > Organizar):
  - rejilla: tamano de celda, separacion y margen configurables; los widgets se ajustan a la celda al soltarlos y nunca se solapan;
  - libre: cada widget se queda en el pixel exacto donde se suelta, con el tamano que se le de, y puede solaparse con otros.

  Cada widget recuerda su posicion en los dos modos, asi que cambiar de uno a otro no pierde nada. La primera vez que se pasa a libre, los widgets aparecen donde estaban en la rejilla.
- **Modo edicion** (`Super+Alt+W` o desde preferencias):
  - arrastrar para mover y estirar o encoger desde cualquier borde o esquina para redimensionar, con el cursor de redimensionar al pasar por encima;
  - mientras se arrastra, una silueta marca donde quedara el widget y su tamano (celdas con rejilla, pixeles en modo libre); si choca con otro widget se pinta en rojo y al soltar vuelve a su sitio;
  - menu de cada widget: modelo, tarjeta, tamanos predefinidos (2x2, 4x2, 4x4, 6x2, 2x4, 6x4) y eliminar;
  - con rejilla, ademas: alinear la fila o la columna con ese widget (arriba, centro, abajo / izquierda, centro, derecha) e igualar altura o anchura;
  - en modo libre, ademas: traer al frente y enviar al fondo.
- **Organizar** (preferencias, solo con rejilla): auto-ordenar, compactar hacia arriba y alinear todas las filas.
- **Perfiles de disposicion**: guardar la disposicion actual con un nombre, cargarla o borrarla, y exportarla o importarla en JSON.
- **Apariencia**: color, opacidad, radio y tipografia comunes, y estilo propio (opacidad y radio) por widget.
- **Barra superior**:
  - estilo pegada arriba o en bloque flotante (separacion con los bordes, radio, borde y sombra) y altura;
  - color y opacidad, con transparencia dinamica opcional: otra opacidad cuando una ventana toca la barra (por ejemplo, al maximizar);
  - islas: fondo propio (pildora) para cada elemento por separado, con color, opacidad y radio comunes; con la barra al 0 % de opacidad, unos elementos quedan en pildoras y otros sin fondo;
  - vista previa en vivo en las preferencias, con un boton que simula una ventana maximizada para ver la transparencia dinamica;
  - que mostrar: Actividades, reloj (posicion, dia de la semana, fecha y segundos), ajustes rapidos, distribucion de teclado, menu de accesibilidad y menu de aplicaciones.
    El formato del reloj edita las claves del sistema `clock-show-weekday`, `clock-show-date` y `clock-show-seconds` de `org.gnome.desktop.interface`, por lo que afecta a toda la sesion.
- **Menu de aplicaciones** (inspirado en ArcMenu, codigo propio): boton en la barra superior con 24 disenos, que en Preferencias > Menu > Diseno del menu se eligen pulsando su boceto (pintado con los colores del menu). Estan agrupados como en ArcMenu; la ultima columna indica el diseno de ArcMenu en el que se inspira cada uno:

  | Grupo | Diseno (`appmenu-layout`) | Que muestra | Equivale en ArcMenu |
  | --- | --- | --- | --- |
  | Tradicionales | `classic` | Buscador con boton de apagar; categorias con icono, accesos y sesion debajo; aplicaciones a la derecha | Brisk |
  | | `sidebar-places` | Una lista que pasa de categorias a aplicaciones, buscador abajo y columna con usuario, lugares, accesos y sesion | ArcMenu |
  | | `categories-right` | Buscador con boton de apagar; categorias solo con texto a la izquierda y aplicaciones | Budgie |
  | | `categories-hover` | Categorias que se eligen al pasar el raton, sin buscador, y enlace a Actividades abajo | GNOME Menu |
  | | `rail-categories` | Barra de favoritos y sesion, buscador, categorias con icono y aplicaciones | Mint |
  | | `header-categories` | Cabecera con usuario, accesos y apagado; buscador, categorias con icono y aplicaciones | Whisker |
  | Modernos | `grid` | Ancladas en rejilla, mas usadas en dos columnas y pie con usuario | 11 |
  | | `pinned-list` | Ancladas en rejilla y pie con usuario | a.z. |
  | | `header-grid` | Cabecera con usuario y buscador; categorias con la sesion debajo y rejilla | Enterprise |
  | | `rail-grid` | Barra de iconos abajo, avatar grande, buscador y rejilla | Insider |
  | | `tabs` | Cabecera de usuario, buscador, categorias navegables y 5 pestanas abajo | Plasma |
  | | `folders` | Rejilla de iconos grandes y las carpetas de GNOME como botones abajo | Pop |
  | | `two-column` | Rejilla de todas las aplicaciones y columna con usuario, lugares, accesos y sesion | Redmond |
  | | `sleek` | Ancladas en rejilla y columna con avatar grande, lugares y apagado | Sleek |
  | | `icon-categories` | Estrecho: barra con usuario, lugares y sesion, categorias navegables y buscador abajo | tognee |
  | | `dash` | Rejilla de iconos grandes y categorias como iconos abajo | Unity |
  | | `rail-list-tiles` | Barra de iconos, lista completa con buscador abajo y mosaico de ancladas | Windows |
  | | `zest` | Columna izquierda con usuario, lugares y sesion; categorias, aplicaciones y buscador abajo | Zest |
  | Tactiles | `centered-grid` | Rejilla de todas las aplicaciones con iconos un 50 % mayores | Chromebook |
  | | `paged-grid` | Rejilla con botones para pasar a categorias | Elementary |
  | Lanzadores | `overview` | Sin menu: el boton abre la cuadricula de aplicaciones de GNOME | GNOME Overview |
  | | `runner` | Solo un buscador, que se abre en el centro de la barra | Runner |
  | Alternativos | `raven` | Panel a toda la altura de la pantalla con barra de iconos | Raven |
  | | `compact` | Una sola lista con favoritos, mas usadas y todas | (propio) |

  Cada diseno ajusta la anchura configurada a su forma (los de una sola lista son mas estrechos y los de rejilla ancha, mas anchos), con un minimo de 280 px. Las categorias navegables muestran la lista de categorias y, al pulsar una, sus aplicaciones con un boton para volver. Las rejillas usan como maximo las columnas configuradas y menos si no caben junto a las barras laterales. Los lugares son las carpetas del usuario (personal, Documentos, Descargas, Imagenes, Musica y Videos) que existen en el sistema.

  Incluye buscador (sin distinguir tildes), accesos a Archivos, Ajustes y Terminal, y botones para bloquear, cerrar sesion, suspender, reiniciar y apagar. Se puede configurar la posicion, el icono (del tema o una imagen), el texto, el tamano, las columnas, el tamano de los iconos, el color, la opacidad y el radio. Atajo: `Super+Alt+Espacio`.
- **Dock**: edita los ajustes del propio Ubuntu Dock:
  - interruptor "Mostrar el dock", que activa o desactiva la extension del dock del sistema (la misma que la aplicacion Extensiones); si se desactiva alli, desde aqui se vuelve a mostrar;
  - estilo pegado al borde o en bloque, posicion, tamano de iconos y longitud;
  - ocultacion automatica e inteligente, retardos, presion y animacion;
  - transparencia fija o dinamica (opacidad minima y maxima), color, esquinas, indicadores y retroiluminacion;
  - acciones de clic y rueda, vista previa y aislamiento por espacio de trabajo o monitor.
  - extras que el Ubuntu Dock no trae y aplica la propia extension: separacion del borde (con el estilo "en bloque" queda un dock flotante) e icono propio para el boton de mostrar aplicaciones (nombre de icono del tema o una imagen).
  - informacion junto al dock: con el dock abajo y "en bloque", rellena el hueco a cada lado del bloque con islas de indicadores opcionales (tiempo, CPU, RAM, disco, red, bateria, fecha y hora). Cada indicador se pone a la izquierda, a la derecha o en ninguna. Clic derecho sobre una isla para cambiar sus indicadores o la ciudad del tiempo.
  
  Solo aparecen las opciones que existen en la version instalada.

Todo esta incluido en la extension: no hace falta instalar ArcMenu, Dash to Panel ni otras extensiones (el dock es el Ubuntu Dock que ya trae Ubuntu).

## Instalacion

Requisitos: `gnome-shell` y `glib-compile-schemas` (paquete `libglib2.0-bin`, instalado por defecto en Ubuntu).

### Dependencias recomendadas

La extension carga sin ellas, pero algunas partes no funcionan del todo:

| Componente | Para que se usa | Paquete |
|---|---|---|
| Ubuntu Dock (o Dash to Dock) activado | Pagina Dock, dock flotante e indicadores junto al dock | `gnome-shell-extension-ubuntu-dock` (de serie en Ubuntu) |
| GNOME Tiempo con una ubicacion anadida | Ubicacion del indicador del tiempo junto al dock; sin ella se deduce de la zona horaria. Tambien se abre al pulsar el widget del tiempo | `gnome-weather` |
| GNOME Calendario (o Evolution) | Se abre al pulsar el widget de calendario | `gnome-calendar` |
| git y el clon del repositorio | Boton "Actualizar" de las preferencias | `git` |
| Herramienta de preferencias | `gnome-extensions prefs` | `gnome-shell-extension-prefs` |
| Reproductor con MPRIS | Widget multimedia (Rhythmbox, Spotify, Firefox, VLC...) | El que se prefiera |
| Conexion a internet | Tiempo y sol (Open-Meteo), GitHub y RSS | - |

GNOME Tiempo y GNOME Calendario cuentan tambien si estan instalados como flatpak.

Desde las preferencias (General > Dependencias) se ve el estado de cada una y se arregla lo que falta sin abrir una terminal:

- "Instalar" instala con apt los paquetes que falten. La contrasena de administrador la pide el dialogo de GNOME (`pkexec`).
- "Activar" activa el dock si esta instalado pero desactivado.
- "Abrir Tiempo" abre GNOME Tiempo para anadir la ciudad; despues, el boton de recargar del grupo vuelve a comprobar.

Si se instala el dock, hay que cerrar sesion y volver a entrar para que GNOME Shell lo cargue.

Para instalar con apt los paquetes de la tabla que falten desde la terminal (pide `sudo` y confirmacion antes de instalar):

```bash
sudo apt update
bash scripts/install.sh deps
```

Para comprobar el estado sin instalar nada (dock activado, ubicacion del tiempo, aplicaciones y git):

```bash
bash scripts/install.sh check
```

`bash scripts/install.sh` hace esta misma comprobacion al terminar la instalacion. La ubicacion del tiempo no se puede configurar desde el script: hay que abrir GNOME Tiempo y anadir la ciudad.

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

   Las paginas Menu, Barra superior y Dock siguen el estilo de las preferencias de ArcMenu: una lista corta de filas con flecha, agrupadas por pregunta ("Que aspecto debe tener el menu"), que abren cada una su subpagina con boton de volver. Las subpaginas de la barra superior llevan su propia vista previa.

10. Pulsar `Super+Alt+W` para entrar en el modo edicion y colocar los widgets.

### Actualizar

Desde la carpeta donde se clono el repositorio:

```bash
bash scripts/install.sh update
```

El script descarga los cambios de GitHub (`git pull --ff-only`), muestra
la version y los commits nuevos y reinstala la extension. Si ya esta al
dia no hace nada (`FORCE_REINSTALL=1 bash scripts/install.sh update` para
reinstalar igualmente). Se niega a actualizar si hay cambios locales en el
clon o si la rama no sigue a una rama remota. La configuracion guardada
en GSettings se conserva.

Tambien se puede hacer desde Preferencias > General > Actualizaciones:
"Buscar actualizaciones" compara la version instalada con el
`version-name` del `metadata.json` de la rama `main` en GitHub, y
"Actualizar" ejecuta el mismo `scripts/install.sh update` en el clon.
Para que las preferencias encuentren el clon, `install.sh` guarda su ruta
en el fichero `repo-path` de la extension instalada; si se mueve o se
borra el clon, hay que volver a instalar desde la nueva ubicacion.

Despues, cerrar sesion y volver a entrar para cargar la nueva version.

Al publicar una version nueva hay que subir `version-name` en
`metadata.json`; si no, "Buscar actualizaciones" no la detecta (aunque
"Actualizar" descarga igualmente lo que haya en `main`).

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
| `layout` | Disposicion de los widgets en JSON (posicion en la rejilla y en modo libre, tamano, modelo, tarjeta, configuracion y estilo de cada uno) |
| `placement-mode` | Colocacion de los widgets: `grid` (rejilla) o `free` (libre) |
| `profiles` | Perfiles de disposicion guardados, en JSON `{nombre: disposicion}` |
| `edit-mode`, `show-grid` | Modo edicion y rejilla visible |
| `cell-size`, `cell-gap`, `grid-margin`, `monitor-index` | Geometria de la rejilla |
| `card-color`, `card-opacity`, `foreground-color`, `accent-color`, `corner-radius`, `font-family` | Tema de las tarjetas |
| `clock-24h`, `calendar-first-day` | Formato |
| `topbar-*` | Barra superior: estilo (`topbar-style`), altura, bloque flotante, fondo y transparencia dinamica, elementos visibles (`topbar-show-activities`, `-clock`, `-quick-settings`, `-keyboard`, `-a11y`), islas (`topbar-island-items` con `appMenu`, `activities`, `clock`, `keyboard`, `a11y`, `quickSettings`; `topbar-island-color`, `-opacity`, `-radius`) |
| `appmenu-*` | Menu de aplicaciones: diseno (`appmenu-layout`, uno de los 24 de la tabla de arriba), posicion, boton, tamano, apariencia y contenido |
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

La informacion junto al dock usa estas claves de la extension:

| Clave | Uso |
| --- | --- |
| `dock-info-left`, `dock-info-right` | Indicadores de cada isla: `weather`, `cpu`, `memory`, `disk`, `network`, `battery`, `clock`. Vacias por defecto (no se muestra nada). |
| `dock-info-weather-city` | Ciudad del tiempo. Vacia = ubicacion del sistema: la primera guardada en GNOME Tiempo y, si no hay, la ciudad de la zona horaria. |
| `dock-info-color`, `dock-info-opacity`, `dock-info-radius` | Fondo y esquinas de las islas. |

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
`core/widgetCatalog.js`, con sus modelos en `variants` (el primero es el
de por defecto). La clase lee el modelo elegido en `this.variant` dentro
de `buildContent()`. Cada modelo necesita ademas su boceto para la
galeria de preferencias en `core/previewSketches.js` (los tests fallan si
falta). Los dibujos con Cairo (esferas, anillos, arcos, reloj binario,
graficas, medidores y luna) estan
en `shell/drawing.js` y sus calculos en `core/widgetGraphics.js`.

## Limitaciones conocidas

- La capa de widgets usa `Main.layoutManager._backgroundGroup`, una API privada de GNOME Shell. Es la unica capa situada entre el fondo y las ventanas, pero puede cambiar en futuras versiones.
- Los iconos del escritorio de Ubuntu (extension *Desktop Icons NG*) se dibujan en una ventana transparente que puede quedar por encima de los widgets y capturar sus clics. Pendiente de comprobar en 26.04.
- Si otra extension modifica la barra superior (Just Perfection, Blur my Shell), sus ajustes pueden pisarse con los de esta.
- El Ubuntu Dock no tiene ajustes para separarlo del borde ni para cambiar el icono del lanzador: la extension lo hace con CSS sobre los selectores internos del dock (`#dashtodockContainer`, `#dash`, `.show-apps-icon`), que podrian cambiar en futuras versiones del dock. Con el estilo "pegado al borde" la separacion deja una franja vacia. Un icono del tema elegido para el lanzador se muestra con sus colores originales, sin adaptarse al color del tema.
- Las islas junto al dock se colocan leyendo la posicion de `#dash` dentro de `#dashtodockContainer` y la franja que reserva el dock. Solo aparecen con el dock abajo, siempre visible y en bloque: si se oculta solo o ocupa todo el borde no hay hueco que rellenar. El tiempo de las islas va siempre en grados Celsius.
- En modo libre, un widget anadido desde preferencias aparece en el primer hueco de la rejilla, que puede quedar encima de otro colocado a mano; basta con moverlo.
- La transparencia dinamica de la barra se recalcula con los eventos de ventana (maximizar, mover, cambiar de espacio de trabajo); mientras se arrastra una ventana se actualiza al soltarla.
- El atajo por defecto del menu es `Super+Alt+Espacio` porque `Super+Espacio` ya cambia la fuente de entrada en GNOME.
- Servicios externos que usan los widgets (todos sin clave ni cuenta, con timeout de 15 s y cache en memoria): Open-Meteo para el tiempo y para convertir ciudades en coordenadas, los feeds RSS que configures, `github.com` para las contribuciones y las caratulas remotas de los reproductores. No se envia ningun dato personal salvo lo que tu configures (ciudad, usuario de GitHub).
- El widget de GitHub lee la pagina publica del calendario de contribuciones, que no es una API documentada: si GitHub cambia su HTML, el widget mostrara "Sin datos" hasta que se adapte el parser.
- La calculadora solar tiene una precision de un par de minutos; la fase lunar, de unas horas.

## Licencia

GPL-3.0-or-later.
