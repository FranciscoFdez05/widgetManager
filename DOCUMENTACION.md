# Documentación de Widget Manager

Detalle técnico y referencia completa de la extensión. Para instalarla y empezar a usarla, consulta el [README](README.md).

Los nombres de páginas y botones se escriben como aparecen en la aplicación, que no usa tildes.

## Contenido

- [Arquitectura](#arquitectura)
- [Widgets](#widgets)
- [Escritorio y modo edición](#escritorio-y-modo-edición)
- [Perfiles y copias de seguridad](#perfiles-y-copias-de-seguridad)
- [Apariencia e idioma](#apariencia-e-idioma)
- [Barra superior](#barra-superior)
- [Menú de aplicaciones](#menú-de-aplicaciones)
- [Dock](#dock)
- [Configuración](#configuración)
- [Formatos de datos](#formatos-de-datos)
- [Red y privacidad](#red-y-privacidad)
- [Script de instalación](#script-de-instalación)
- [Desarrollo](#desarrollo)
- [Limitaciones y API privadas](#limitaciones-y-api-privadas)

## Arquitectura

La extensión se ejecuta en dos procesos que solo se comunican por GSettings: GNOME Shell dibuja los widgets, la barra, el menú y las islas del dock, y la ventana de preferencias (libadwaita) edita los ajustes.

### Estructura de carpetas

| Ruta | Contenido |
|---|---|
| `extension.js` | Ciclo de vida: crea las piezas en `enable()` y las destruye en `disable()` |
| `prefs.js` | Ventana de preferencias |
| `core/` | Lógica pura, sin dependencias de GNOME: rejilla, disposición, perfiles, temas y lectura de datos |
| `core/locales/` | Diccionarios de traducción |
| `shell/` | Integración con GNOME Shell: escritorio, barra, dock, red y sensores |
| `shell/appMenu/` | Menú de aplicaciones: catálogo, botón, diseños y piezas visuales |
| `widgets/` | Un módulo por widget, su clase base y la fábrica que los crea |
| `prefs/` | Páginas y grupos de preferencias, y adaptadores del Ubuntu Dock |
| `schemas/` | Esquema de GSettings |
| `stylesheet.css` | Estilos de la extensión en GNOME Shell |
| `scripts/` | Instalación y comprobación de sintaxis |
| `tests/` | Pruebas de `core/` con el ejecutor de Node |
| `.github/workflows/` | Integración continua |

### Piezas principales

| Pieza | Función |
|---|---|
| `DesktopManager` | Crea un `DesktopController` por monitor y mueve widgets entre ellos |
| `DesktopController` | Calcula la rejilla de un monitor y sincroniza los widgets con la disposición guardada |
| `WidgetFrame` | Tarjeta de cada widget: arrastre, tiradores y menú de edición |
| `BaseWidget` | Clase base: temporizadores, tareas asíncronas, pausa y limpieza |
| `LayoutStore` y `LayoutHistory` | Lectura y escritura de la disposición, y deshacer o rehacer |
| `ProfileSwitcher` | Cambio automático de perfil |
| `TopBarController` | Estilo, islas y elementos visibles de la barra |
| `AppMenuController` | Botón, atajo y menú de aplicaciones |
| `DockController` y `DockInfoController` | Hoja de estilos del dock e islas a sus lados |
| `SystemEvents` | Suspensión, red y pantalla completa |
| `HttpClient` | Peticiones con tiempo límite, tamaño máximo y caché |

Cada pieza se activa por separado: si una falla, el error queda en el registro y las demás siguen funcionando. Lo mismo ocurre con un widget o un monitor que falle.

## Widgets

### Tipos

Los tamaños se expresan en celdas de la rejilla (ancho x alto).

| Tipo | Widget | Tamaño inicial | Mínimo | Refresco |
|---|---|---|---|---|
| `clock` | Reloj | 4x2 | 2x1 | 1 s |
| `calendar` | Calendario | 4x4 | 3x3 | 60 s |
| `notes` | Notas rápidas | 3x3 | 2x2 | Al editar |
| `system` | Monitor del sistema | 4x3 | 3x2 | Configurable, 2 s |
| `media` | Multimedia | 6x3 | 4x2 | 1 s |
| `weather` | Tiempo | 4x3 | 2x2 | 30 min |
| `solar` | Sol y luna | 4x3 | 3x2 | 60 s |
| `rss` | Noticias (RSS) | 5x4 | 3x2 | Configurable, 30 min |
| `github` | Contribuciones GitHub | 6x3 | 4x2 | 1 h |
| `pomodoro` | Pomodoro | 3x3 | 2x2 | 1 s |
| `worldClock` | Reloj mundial | 4x3 | 3x2 | 15 s |
| `tasks` | Tareas | 4x4 | 2x2 | Al editar |
| `battery` | Batería y dispositivos | 4x3 | 2x2 | 60 s |
| `countdown` | Cuenta atrás | 4x3 | 2x1 | 15 s |
| `photos` | Marco de fotos | 5x4 | 2x2 | Configurable, 60 s |
| `command` | Script propio | 4x3 | 2x1 | Configurable, 60 s |

Mientras una aplicación a pantalla completa tapa su monitor, los widgets dejan de leer datos y de repintar. El Pomodoro sigue contando y avisando. Al volver de una suspensión se refrescan al momento, y los que descargan datos también lo hacen cuando vuelve la red.

### Modelos

El modelo se elige al añadir el widget, en su menú del modo edición o en la página **Widgets**, donde cada uno se muestra como un boceto con los colores del tema.

| Widget | Modelos (el primero es el de por defecto) |
|---|---|
| Reloj | Digital (`digital`); Analógico (`analog`); Minimalista (`minimal`); Vertical (`stacked`): horas sobre minutos; Binario (`binary`): dígitos en puntos; En palabras (`words`): «Son las tres y cuarto» |
| Calendario | Mes (`month`); Día destacado (`day`); Semana (`week`); Progreso del año (`year`): día del año, semana y barra; Próximos días (`strip`); Agenda (`agenda`): eventos de los próximos 7 días, 20 como máximo |
| Notas rápidas | Nota (`note`); Lista (`list`): cada línea es un punto; Destacada (`highlight`): texto grande; Posit (`sticky`): fondo de acento; Con titular (`titled`): primera línea en grande |
| Monitor del sistema | Barras (`bars`); Anillos (`rings`); Compacto (`compact`): solo porcentajes; Gráfica (`graph`): historial de CPU y RAM; Medidores (`gauges`): semicirculares; Anillos vertical (`stackedRings`): porcentaje dentro del anillo |
| Multimedia | Completo (`full`); Compacto (`compact`): una fila sin carátula; Carátula (`cover`); Solo controles (`controls`); Solo texto (`text`): título, artista y álbum |
| Tiempo | Completo (`full`); Compacto (`compact`): icono y temperatura; Previsión (`forecast`): por horas; Detallado (`detailed`): sensación térmica, humedad y viento; Minimalista (`minimal`) |
| Sol y luna | Completo (`full`); Arco solar (`arc`); Compacto (`compact`); Luna (`moon`): fase dibujada; Horario (`times`): salida, puesta y duración del día |
| Noticias (RSS) | Lista (`list`); Solo titulares (`headlines`); Una a una (`rotating`): cambia cada 15 s; Compacto (`compact`): titular y antigüedad en una línea; Destacada (`featured`): la última en grande |
| Contribuciones GitHub | Completo (`full`); Solo mapa (`heatmap`); Solo cifras (`stats`); Racha (`streak`): días seguidos; Última semana (`week`) |
| Pomodoro | Completo (`full`); Anillo (`ring`); Minimalista (`minimal`); Barra (`bar`); Sesiones (`sessions`): un punto por sesión del ciclo |
| Reloj mundial | Lista (`list`); Columnas (`columns`); Analógicos (`analog`); Principal (`primary`): primera zona en grande; Día y noche (`daynight`): sol de 7:00 a 20:00 y luna el resto |
| Tareas | Lista (`list`); Solo pendientes (`pending`); Progreso (`progress`): hechas y siguiente; Siguiente (`next`); Posit (`sticky`) |
| Batería y dispositivos | Lista (`list`): con barras; Anillos (`rings`); Compacto (`compact`); Medidores (`gauges`); Principal (`primary`): primer dispositivo en grande |
| Cuenta atrás | Días (`days`); Detallado (`detailed`): días, horas y minutos; Minimalista (`minimal`); Semanas (`weeks`); Destacada (`banner`): fondo de acento |
| Marco de fotos | Rellenar (`cover`): recorta lo que sobra; Completa (`contain`); Polaroid (`polaroid`); Con título (`caption`); Con marco (`framed`) |
| Script propio | Texto (`text`); Terminal (`terminal`); Cifra grande (`figure`); Centrado (`centered`); Destacada (`highlight`) |

### Tarjeta

| Valor | Aspecto |
|---|---|
| `card` | Con fondo |
| `transparent` | Sin fondo; el texto lleva sombra |
| `outline` | Solo borde |

### Opciones

Se cambian desplegando el widget en la página **Widgets**. Los textos se guardan al pulsar el botón de aplicar.

| Widget | Opción | Clave | Valores | Por defecto |
|---|---|---|---|---|
| Reloj | Mostrar segundos | `showSeconds` | Activado, desactivado | Desactivado |
| Reloj | Mostrar fecha | `showDate` | Activado, desactivado | Activado |
| Monitor del sistema | Intervalo de refresco (s) | `intervalSeconds` | 1 a 60 | `2` |
| Monitor del sistema | Ruta del disco | `diskPath` | Texto | `/` |
| Monitor del sistema | Mostrar temperatura de la CPU | `showTemperature` | Activado, desactivado | Desactivado |
| Monitor del sistema | Mostrar red | `showNetwork` | Activado, desactivado | Desactivado |
| Monitor del sistema | Mostrar GPU (solo AMD) | `showGpu` | Activado, desactivado | Desactivado |
| Multimedia | Reproductores preferidos | `preferredPlayers` | Texto | Vacío |
| Multimedia | Mostrar progreso | `showProgress` | Activado, desactivado | Activado |
| Tiempo | Ciudad | `city` | Texto | `Madrid` |
| Tiempo | Unidades | `units` | `celsius`, `fahrenheit` | `celsius` |
| Tiempo | Horas de prevision | `hourlyCount` | 0 a 8 | `6` |
| Sol y luna | Ciudad | `city` | Texto | `Madrid` |
| Noticias (RSS) | Titulo | `title` | Texto | `Noticias` |
| Noticias (RSS) | Feeds | `feeds` | Texto | Vacío |
| Noticias (RSS) | Noticias a mostrar | `maxItems` | 1 a 20 | `6` |
| Noticias (RSS) | Refresco (min) | `refreshMinutes` | 5 a 240 | `30` |
| Contribuciones GitHub | Usuario de GitHub | `username` | Texto | Vacío |
| Contribuciones GitHub | Semanas a mostrar | `weeks` | 4 a 53 | `26` |
| Pomodoro | Trabajo (min) | `workMinutes` | 1 a 120 | `25` |
| Pomodoro | Descanso corto (min) | `shortBreakMinutes` | 1 a 60 | `5` |
| Pomodoro | Descanso largo (min) | `longBreakMinutes` | 1 a 120 | `15` |
| Pomodoro | Sesiones hasta el descanso largo | `sessionsBeforeLongBreak` | 1 a 12 | `4` |
| Reloj mundial | Zonas horarias | `zones` | Texto | `Europe/London, America/New_York, Asia/Tokyo` |
| Tareas | Titulo | `title` | Texto | `Tareas` |
| Cuenta atrás | Titulo | `title` | Texto | Vacío |
| Cuenta atrás | Fecha (AAAA-MM-DD o AAAA-MM-DD HH:MM) | `target` | Texto | Vacío |
| Marco de fotos | Carpeta (vacio = Imagenes) | `folder` | Texto | Vacío |
| Marco de fotos | Cambiar cada (s) | `intervalSeconds` | 5 a 86400 | `60` |
| Marco de fotos | Orden aleatorio | `shuffle` | Activado, desactivado | Activado |
| Script propio | Permitir que se ejecute | `enabled` | Activado, desactivado | Desactivado |
| Script propio | Titulo | `title` | Texto | Vacío |
| Script propio | Comando | `command` | Texto | Vacío |
| Script propio | Repetir cada (s) | `intervalSeconds` | 2 a 86400 | `60` |

Además, Reloj, Calendario, Monitor del sistema, Tiempo, Sol y luna y Reloj mundial tienen la opción «Aplicacion al pulsar» (`appId`), que acepta un identificador `.desktop`. Vacía, abre la aplicación de GNOME correspondiente, incluidas las versiones flatpak y snap conocidas.

### Detalles por widget

- **Notas y tareas:** se escriben en un cuadro de texto de hasta 10 000 caracteres. En las tareas, cada línea es una tarea y las hechas empiezan por `[x]`.
- **Monitor del sistema:** la temperatura sale de `/sys/class/hwmon` y el uso de la GPU, de `gpu_busy_percent`. La gráfica guarda 60 muestras. Si falta un dato se muestra `n/d`.
- **Tiempo:** las horas de previsión solo se muestran si la tarjeta mide al menos 150 px de alto.
- **Sol y luna:** se calcula en local; la red solo se usa para convertir la ciudad en coordenadas.
- **Batería:** lee UPower e incluye los periféricos que informan de su carga.
- **Cuenta atrás:** admite `AAAA-MM-DD` o `AAAA-MM-DD HH:MM`, en hora local.
- **Marco de fotos:** lee hasta 2000 imágenes JPEG, PNG, WebP, AVIF, GIF o HEIF de una carpeta. Vacía, usa la carpeta Imágenes. Admite `~`.
- **Script propio:** ejecuta el comando con `/bin/sh`, de uno en uno, durante 15 segundos como máximo. Muestra hasta 16 KB y 60 líneas, incluidos los errores, sin códigos de color; «Cifra grande» solo usa la primera línea.

## Escritorio y modo edición

### Colocación

- **Rejilla:** los widgets encajan en celdas y no se solapan. La rejilla ocupa el área de trabajo de borde a borde.
- **Libre:** cada widget se queda en el píxel exacto y puede solaparse con otros. Al pasar a este modo por primera vez, aparece donde estaba en la rejilla.

Cada widget guarda las dos posiciones, así que cambiar de modo no pierde nada.

### Ratón

1. Arrastra el widget para moverlo o un borde o esquina para redimensionarlo. Una silueta marca dónde quedará y, al redimensionar, su tamaño.
2. Si lo sueltas sobre otro widget de la rejilla, va al hueco libre más cercano.
3. Si no hay hueco, o si al redimensionarlo choca con otro, la silueta se pinta en rojo y el widget vuelve a su sitio.

### Menú de cada widget

| Acción | Rejilla | Libre |
|---|---|---|
| Modelo y tarjeta | Sí | Sí |
| Tamaños 2x2, 4x2, 4x4, 6x2, 2x4 y 6x4 | Sí | Sí |
| Mover a otro monitor, duplicar y eliminar | Sí | Sí |
| Alinear la fila o la columna e igualar altura o anchura | Sí | No |
| Traer al frente y enviar al fondo | No | Sí |

### Teclado

El [README](README.md#atajos) lista las teclas. Las flechas saltan los widgets que haya en medio. El teclado solo actúa cuando el escritorio tiene el foco, que recibe al pulsar un widget.

### Historial

Guarda los últimos 50 cambios de la disposición, también los hechos desde preferencias. Vive en memoria y se vacía al bloquear la pantalla, cerrar sesión o desactivar la extensión.

### Organizar

En la página **Widgets**, solo con rejilla y sobre el monitor principal:

- «Auto-ordenar» recoloca los widgets en filas, sin huecos.
- «Compactar hacia arriba» sube cada widget hasta el primer hueco de su columna.
- «Alinear filas» iguala el borde superior de los widgets que comparten fila.

### Varios monitores

Cada pantalla tiene su rejilla. Los widgets nuevos aparecen en el monitor principal. Al desconectar una pantalla, sus widgets se ocultan, y vuelven al conectarla.

## Perfiles y copias de seguridad

### Perfiles

Un perfil guarda la disposición completa, con notas, tareas y opciones de cada widget. Con «Incluir apariencia, barra, menu y dock» guarda también esos ajustes, salvo los atajos y los propios del Ubuntu Dock. El máximo es de 30 perfiles, con nombres de hasta 40 caracteres.

La disposición actual se exporta e importa en JSON desde el mismo grupo.

### Cambio automático

Las reglas funcionan por horario o por número de monitores:

1. Se aplica la primera regla que se cumpla. Un horario puede cruzar la medianoche y no incluye la hora final.
2. La regla actúa solo cuando empieza a cumplirse. Si después cargas otro perfil a mano, se respeta.
3. Antes de cambiar, la disposición se guarda en el perfil que estuviera cargado o, si no había ninguno, en «Anterior al cambio automatico».
4. En modo edición no se cambia de perfil.

Con reglas de horario, la comprobación se hace cada 30 segundos.

### Copia de seguridad

**Preferencias > General > Copia de seguridad** exporta toda la configuración a un JSON, incluidos perfiles, reglas y atajos. No incluye los ajustes propios del Ubuntu Dock. Al importar, los valores no válidos se ignoran y los scripts entran apagados, también los de los perfiles. El fichero no puede pasar de 4 MB.

También se puede hacer desde la terminal, pero así **no se apagan los scripts** al restaurar:

```bash
dconf dump /org/gnome/shell/extensions/widget-manager/ > widget-manager.conf
dconf load /org/gnome/shell/extensions/widget-manager/ < widget-manager.conf
```

## Apariencia e idioma

Color, opacidad, radio y tipografía son comunes. Cada widget puede tener su propia opacidad y su propio radio con «Estilo propio».

Con «Los de GNOME», las tarjetas siguen el estilo claro u oscuro del sistema y, desde GNOME 47, su color de acento.

El idioma se elige según el sistema: español, inglés y, para cualquier otro, inglés.

## Barra superior

Mientras «Personalizar la barra superior» esté desactivado, la extensión no toca la barra. Las opciones se reparten en subpáginas con su propia vista previa:

| Subpágina | Opciones |
|---|---|
| Forma | Pegada o en bloque flotante, y altura |
| Bloque flotante | Separación, radio, sombra y borde. Solo aparece con el estilo en bloque |
| Fondo | Color, opacidad y transparencia dinámica |
| Islas | Fondo propio por elemento, con color, opacidad y radio comunes |

- La **transparencia dinámica** cambia la opacidad cuando una ventana toca la barra. Mientras se arrastra una ventana, se actualiza al soltarla.
- Las **islas** con la barra al 0 % de opacidad quedan como píldoras sueltas.
- La **vista previa** tiene un botón que simula una ventana maximizada.
- El **formato del reloj** cambia `clock-show-weekday`, `clock-show-date` y `clock-show-seconds` de `org.gnome.desktop.interface`, así que afecta a toda la sesión.
- GNOME solo muestra la distribución de teclado si hay más de una, y el menú de accesibilidad si está activado en Ajustes.

## Menú de aplicaciones

Se configura en la página **Menu** y se abre con el botón de la barra o con `Super+Alt+Espacio`. `Super+Espacio` ya cambia la fuente de entrada en GNOME.

Incluye un buscador que no distingue tildes, accesos a Archivos, Ajustes y Terminal, y botones para bloquear, cerrar sesión, suspender, reiniciar y apagar. Se pueden cambiar la posición, el icono, el texto, el tamaño, los colores y el contenido.

### Diseños del menú

Se agrupan como en ArcMenu y se eligen pulsando su boceto.

| Grupo | Diseño | Nombre en preferencias | Qué muestra | Equivale en ArcMenu |
|---|---|---|---|---|
| Tradicionales | `classic` | Categorías con iconos y accesos | Buscador con botón de apagar; categorías con icono, accesos y sesión debajo; aplicaciones a la derecha | Brisk |
|  | `sidebar-places` | Lista navegable y columna de lugares | Lista que pasa de categorías a aplicaciones, buscador abajo y columna con usuario, lugares, accesos y sesión | ArcMenu |
|  | `categories-right` | Categorías de texto y aplicaciones | Buscador con botón de apagar; categorías de texto a la izquierda y aplicaciones | Budgie |
|  | `categories-hover` | Categorías al pasar el ratón | Categorías que se eligen al pasar el ratón, sin buscador, y enlace a Actividades | GNOME Menu |
|  | `rail-categories` | Barra de favoritos y categorías | Barra de favoritos y sesión, buscador, categorías con icono y aplicaciones | Mint |
|  | `header-categories` | Cabecera de usuario y categorías | Cabecera con usuario, accesos y apagado; buscador, categorías con icono y aplicaciones | Whisker |
| Modernos | `grid` | Ancladas y más usadas | Ancladas en rejilla, más usadas en dos columnas y pie con usuario | 11 |
|  | `pinned-list` | Ancladas en rejilla | Ancladas en rejilla y pie con usuario | a.z. |
|  | `header-grid` | Cabecera con buscador y categorías | Cabecera con usuario y buscador; categorías con la sesión debajo y rejilla | Enterprise |
|  | `rail-grid` | Avatar grande y rejilla | Barra de iconos abajo, avatar grande, buscador y rejilla | Insider |
|  | `tabs` | Pestañas abajo | Cabecera de usuario, buscador, categorías navegables y 5 pestañas abajo | Plasma |
|  | `folders` | Rejilla y carpetas abajo | Rejilla de iconos grandes y las carpetas de GNOME como botones abajo | Pop |
|  | `two-column` | Rejilla y columna de lugares | Rejilla de todas las aplicaciones y columna con usuario, lugares, accesos y sesión | Redmond |
|  | `sleek` | Ancladas y columna con avatar | Ancladas en rejilla y columna con avatar grande, lugares y apagado | Sleek |
|  | `icon-categories` | Estrecho con categorías navegables | Estrecho: barra con usuario, lugares y sesión, categorías navegables y buscador abajo | tognee |
|  | `dash` | Rejilla y categorías abajo | Rejilla de iconos grandes y categorías como iconos abajo | Unity |
|  | `rail-list-tiles` | Barra, lista y mosaico | Barra de iconos, lista completa con buscador abajo y mosaico de ancladas | Windows |
|  | `zest` | Lugares a la izquierda y buscador abajo | Columna izquierda con usuario, lugares y sesión; categorías, aplicaciones y buscador abajo | Zest |
| Táctiles | `centered-grid` | Rejilla de iconos grandes | Rejilla de todas las aplicaciones con iconos un 50 % mayores | Chromebook |
|  | `paged-grid` | Rejilla o categorías | Rejilla con botones para pasar a categorías | Elementary |
| Lanzadores | `overview` | Cuadrícula de aplicaciones de GNOME | Sin menú: el botón abre la cuadrícula de aplicaciones de GNOME | GNOME Overview |
|  | `runner` | Solo buscador, centrado | Solo un buscador, que se abre en el centro de la barra | Runner |
| Alternativos | `raven` | Panel lateral a toda la altura | Panel a toda la altura de la pantalla con barra de iconos | Raven |
|  | `compact` | Compacto: una sola lista | Una sola lista con favoritos, más usadas y todas | Ninguno |

- Cada diseño adapta la anchura configurada a su forma, con un mínimo de 280 px.
- Las rejillas usan como máximo las columnas configuradas, y menos si no caben.
- Las categorías navegables muestran la lista y, al pulsar una, sus aplicaciones con un botón para volver.
- Los lugares son las carpetas del usuario que existen: personal, Documentos, Descargas, Imágenes, Música y Vídeos.

## Dock

La página **Dock** edita los ajustes del Ubuntu Dock o de Dash to Dock, y solo muestra las opciones que existen en la versión instalada:

| Subpágina | Opciones |
|---|---|
| Posicion y tamano | Posición, estilo pegado o en bloque, iconos, longitud y monitores |
| Bloque flotante y lanzador | Separación del borde e icono del botón de aplicaciones |
| Informacion junto al dock | Indicadores de cada lado, ciudad del tiempo y aspecto de las islas |
| Comportamiento | Ocultación automática e inteligente, retardos, presión, animación, clic, rueda, vista previa y aislamiento |
| Apariencia | Transparencia fija o dinámica, color, esquinas, indicadores y retroiluminación |
| Contenido | Favoritas, abiertas, papelera, unidades y botón de aplicaciones |

«Mostrar el dock» activa o desactiva la extensión del dock del sistema, la misma que muestra la aplicación Extensiones.

Los ajustes del dock se guardan en `org.gnome.shell.extensions.dash-to-dock` y se mantienen al desactivar Widget Manager. La separación, el icono y las islas son de esta extensión y desaparecen al desactivarla. La separación y el icono se aplican con una hoja de estilos en `~/.cache/widget-manager/dock.css`.

### Islas junto al dock

Rellenan el hueco a cada lado con los indicadores que elijas. Cada indicador va a la izquierda, a la derecha o en ningún lado. El clic derecho sobre una isla cambia sus indicadores y la ciudad.

Solo se muestran con el dock abajo, siempre visible y en bloque, y si queda sitio. No leen datos mientras están ocultas. El tiempo va siempre en grados Celsius.

Sin ciudad, la ubicación es la primera guardada en GNOME Tiempo y, si no hay, la ciudad de la zona horaria.

## Configuración

Todo se guarda en GSettings, bajo `/org/gnome/shell/extensions/widget-manager/`. No hay variables de entorno de configuración.

Para cambiar una clave desde la terminal, por ejemplo un atajo:

```bash
gsettings --schemadir ~/.local/share/gnome-shell/extensions/widget-manager@francisco/schemas \
  set org.gnome.shell.extensions.widget-manager toggle-edit-mode "['<Super><Alt>e']"
```

### Disposición y perfiles

| Clave | Descripción | Valores | Por defecto |
|---|---|---|---|
| `layout` | Disposición de los widgets, en [JSON](#disposición) | Texto | 4 widgets |
| `placement-mode` | Colocación en rejilla o libre | `grid`, `free` | `'grid'` |
| `show-grid` | Mostrar la rejilla en modo edición | `true`, `false` | `true` |
| `cell-size` | Lado de una celda, en píxeles | 24 a 160 | `48` |
| `cell-gap` | Separación entre celdas, en píxeles | 0 a 48 | `8` |
| `grid-margin` | Margen entre el área de trabajo y la rejilla, en píxeles | 0 a 200 | `8` |
| `monitor-index` | Monitor principal de los widgets; `-1` es el del sistema | -1 a 16 | `-1` |
| `toggle-edit-mode` | Atajo del modo edición | Lista | `['<Super><Alt>w']` |
| `profiles` | Perfiles guardados, en [JSON](#perfiles) | Texto | `'{}'` |
| `profile-rules` | Reglas de cambio automático, en [JSON](#reglas) | Texto | `'[]'` |

### Apariencia

| Clave | Descripción | Valores | Por defecto |
|---|---|---|---|
| `theme-mode` | Colores a mano o los de GNOME | `manual`, `auto` | `'manual'` |
| `card-color` | Fondo de las tarjetas | Texto | `'#1e1e22'` |
| `card-opacity` | Opacidad del fondo de las tarjetas | 0 a 1 | `0.85` |
| `foreground-color` | Color del texto | Texto | `'#ffffff'` |
| `accent-color` | Color de acento | Texto | `'#e0609a'` |
| `corner-radius` | Radio de las esquinas, en píxeles | 0 a 64 | `18` |
| `font-family` | Tipografía; vacío es la del tema | Texto | `''` |
| `clock-24h` | Formato de 24 horas | `true`, `false` | `true` |
| `calendar-first-day` | Primer día de la semana; `0` es domingo | 0 a 6 | `1` |

### Barra superior y sus islas

| Clave | Descripción | Valores | Por defecto |
|---|---|---|---|
| `topbar-enabled` | Aplicar los ajustes de la barra | `true`, `false` | `false` |
| `topbar-color` | Color de fondo | Texto | `'#000000'` |
| `topbar-opacity` | Opacidad del fondo | 0 a 1 | `0.0` |
| `topbar-show-activities` | Mostrar Actividades | `true`, `false` | `true` |
| `topbar-show-clock` | Mostrar el reloj | `true`, `false` | `true` |
| `topbar-clock-position` | Posición del reloj | `left`, `center`, `right` | `'center'` |
| `topbar-show-quick-settings` | Mostrar los ajustes rápidos | `true`, `false` | `true` |
| `topbar-show-keyboard` | Mostrar la distribución de teclado | `true`, `false` | `true` |
| `topbar-show-a11y` | Mostrar el menú de accesibilidad | `true`, `false` | `true` |
| `topbar-style` | Pegada arriba o en bloque flotante | `docked`, `floating` | `'docked'` |
| `topbar-height` | Altura en píxeles; `0` es la del tema | 0 a 64 | `0` |
| `topbar-margin` | Separación con los bordes, en bloque | 0 a 48 | `6` |
| `topbar-radius` | Radio de las esquinas, en bloque | 0 a 32 | `12` |
| `topbar-border-width` | Grosor del borde, en bloque; `0` es sin borde | 0 a 6 | `0` |
| `topbar-border-color` | Color del borde, en bloque | Texto | `'#ffffff'` |
| `topbar-border-opacity` | Opacidad del borde, en bloque | 0 a 1 | `0.15` |
| `topbar-shadow` | Sombra, en bloque | `true`, `false` | `false` |
| `topbar-island-items` | Elementos con isla: `appMenu`, `activities`, `clock`, `keyboard`, `a11y`, `quickSettings` | Lista | `[]` |
| `topbar-island-color` | Color de las islas | Texto | `'#ffffff'` |
| `topbar-island-opacity` | Opacidad de las islas | 0 a 1 | `0.15` |
| `topbar-island-radius` | Radio de las islas; `99` es una píldora | 0 a 99 | `99` |
| `topbar-dynamic-opacity` | Transparencia dinámica | `true`, `false` | `false` |
| `topbar-window-opacity` | Opacidad cuando una ventana toca la barra | 0 a 1 | `0.9` |

### Menú

| Clave | Descripción | Valores | Por defecto |
|---|---|---|---|
| `appmenu-enabled` | Mostrar el menú | `true`, `false` | `false` |
| `appmenu-layout` | Diseño del menú | [24 diseños](#diseños-del-menú) | `'classic'` |
| `appmenu-position` | Posición del botón en la barra | `left`, `center`, `right` | `'left'` |
| `appmenu-show-icon` | Mostrar el icono del botón | `true`, `false` | `true` |
| `appmenu-icon` | Icono: nombre del tema o ruta a una imagen | Texto | `'view-app-grid-symbolic'` |
| `appmenu-label` | Texto del botón; vacío es solo icono | Texto | `''` |
| `appmenu-width` | Anchura en píxeles | 280 a 1400 | `640` |
| `appmenu-height` | Altura en píxeles | 280 a 1200 | `540` |
| `appmenu-grid-columns` | Máximo de columnas de la rejilla | 3 a 10 | `6` |
| `appmenu-grid-icon-size` | Iconos en rejilla, en píxeles | 24 a 96 | `48` |
| `appmenu-list-icon-size` | Iconos en lista, en píxeles | 16 a 48 | `24` |
| `appmenu-background-color` | Color de fondo | Texto | `'#1e1e22'` |
| `appmenu-opacity` | Opacidad del fondo | 0 a 1 | `0.95` |
| `appmenu-foreground-color` | Color del texto | Texto | `'#ffffff'` |
| `appmenu-radius` | Radio de las esquinas | 0 a 40 | `16` |
| `appmenu-show-recent` | Mostrar las aplicaciones más usadas | `true`, `false` | `true` |
| `appmenu-show-quick-links` | Mostrar accesos a Archivos, Ajustes y Terminal | `true`, `false` | `true` |
| `appmenu-show-session-buttons` | Mostrar los botones de sesión | `true`, `false` | `true` |
| `appmenu-show-user` | Mostrar el nombre del usuario | `true`, `false` | `true` |
| `appmenu-toggle` | Atajo del menú | Lista | `['<Super><Alt>space']` |

### Dock e indicadores

| Clave | Descripción | Valores | Por defecto |
|---|---|---|---|
| `dock-margin` | Separación del dock con el borde, en píxeles | 0 a 64 | `0` |
| `dock-show-apps-icon` | Icono del lanzador: nombre del tema o ruta; vacío es el del tema | Texto | `''` |
| `dock-info-left` | Indicadores a la izquierda: `weather`, `cpu`, `memory`, `disk`, `network`, `battery`, `clock` | Lista | `[]` |
| `dock-info-right` | Indicadores a la derecha, con los mismos valores; si uno está en los dos lados, cuenta el izquierdo | Lista | `[]` |
| `dock-info-weather-city` | Ciudad del tiempo; vacío es la ubicación del sistema | Texto | `''` |
| `dock-info-color` | Fondo de las islas | Texto | `'#1e1e1e'` |
| `dock-info-opacity` | Opacidad de las islas | 0 a 1 | `0.8` |
| `dock-info-radius` | Radio de las esquinas de las islas | 0 a 99 | `16` |

### Estado interno

Lo escribe la extensión y no se incluye en las copias de seguridad.

| Clave | Descripción | Valores | Por defecto |
|---|---|---|---|
| `edit-mode` | Modo edición activo | `true`, `false` | `false` |
| `grid-columns` | Columnas de la rejilla actual | Entero | `0` |
| `grid-rows` | Filas de la rejilla actual | Entero | `0` |
| `active-monitor-index` | Monitor principal ya resuelto | Entero | `0` |
| `active-profile` | Último perfil cargado | Texto | `''` |
| `applied-rule` | Última regla aplicada | Texto | `''` |

## Formatos de datos

### Disposición

```json
{
  "version": 1,
  "widgets": [
    {
      "id": "clock-default",
      "type": "clock",
      "col": 0, "row": 0, "w": 4, "h": 2,
      "variant": "digital",
      "cardStyle": "card",
      "config": {"showSeconds": false},
      "style": {"cardOpacity": 0.6, "cornerRadius": 12},
      "free": {"x": 40, "y": 40, "width": 220, "height": 104},
      "monitor": 1
    }
  ]
}
```

- `col`, `row`, `w` y `h` van en celdas, y `free`, en píxeles desde la esquina de la zona de widgets.
- `free` y `monitor` son opcionales. Sin `monitor`, el widget sigue al monitor principal.
- El orden de la lista es el de apilado: el último queda encima.
- Las entradas no válidas, repetidas o de tipos desconocidos se descartan sin afectar al resto.

### Perfiles

```json
{"Trabajo": {"version": 1, "widgets": [], "settings": {"card-opacity": "0.85"}}}
```

`settings` es opcional y guarda cada valor como texto de GVariant.

### Reglas

```json
[
  {"kind": "time", "profile": "Noche", "from": "22:00", "to": "07:00"},
  {"kind": "monitors", "profile": "Mesa", "count": 2}
]
```

### Fichero de copia de seguridad

```json
{"format": "widget-manager-config", "version": 1, "settings": {"cell-size": "48"}}
```

## Red y privacidad

| Servicio | Uso | Datos que recibe |
|---|---|---|
| `api.open-meteo.com` | Previsión del tiempo | Coordenadas de la ciudad |
| `geocoding-api.open-meteo.com` | Convertir la ciudad en coordenadas | Nombre de la ciudad |
| Feeds RSS o Atom | Noticias | Ninguno |
| `github.com` | Contribuciones | Usuario configurado |
| Dirección de la carátula | Imagen del reproductor | Ninguno |
| `raw.githubusercontent.com` | «Buscar actualizaciones», solo al pulsarlo | Ninguno |

Las peticiones caducan a los 15 segundos, no aceptan más de 5 MB y solo usan HTTP o HTTPS. La caché vive en memoria. Los enlaces de las noticias solo se abren si son HTTP o HTTPS. Si GNOME Tiempo no está instalado, pulsar el widget abre `yr.no` en el navegador con las coordenadas de la ciudad.

## Script de instalación

| Orden | Qué hace |
|---|---|
| `bash scripts/install.sh` | Copia la extensión a `~/.local/share/gnome-shell/extensions/widget-manager@francisco`, compila el esquema y comprueba los componentes opcionales |
| `bash scripts/install.sh check` | Comprueba los componentes opcionales sin cambiar nada |
| `bash scripts/install.sh deps` | Instala con apt los paquetes recomendados que falten; pide `sudo` y confirmación |
| `bash scripts/install.sh update` | Descarga los cambios con `git pull --ff-only`, muestra los commits nuevos y reinstala |
| `bash scripts/install.sh pack` | Crea el zip en `dist/` |
| `bash scripts/install.sh uninstall` | Desactiva y borra la extensión, y conserva los ajustes |

- Si ya está al día, `update` no hace nada. Para reinstalar igualmente: `FORCE_REINSTALL=1 bash scripts/install.sh update`.
- La instalación guarda la ruta del clon en el fichero `repo-path` de la extensión instalada, que usa el botón «Actualizar».
- «Buscar actualizaciones» compara la versión instalada con `version-name` en la rama `main` de GitHub.
- El grupo **Dependencias** de las preferencias instala con `pkexec` y `apt-get`, activa el dock si estaba desactivado y abre GNOME Tiempo para añadir la ciudad.

## Desarrollo

### Pruebas

```bash
npm test
npm run check
```

`npm test` ejecuta las pruebas de `core/` y `npm run check` analiza la sintaxis de todos los módulos y busca imports sin usar. Hace falta Node.js 21 o posterior, porque Node.js 20 no expande el patrón de ficheros de las pruebas; el CI usa la 22.

### Integración continua

En cada push a `main`, en cada etiqueta `v*` y en cada pull request, GitHub Actions ejecuta las pruebas, compila el esquema en modo estricto, guarda el zip como artefacto y lo prueba con `scripts/smokeTest.sh`: lo instala en un GNOME Shell sin pantalla, con dos monitores y un widget de cada tipo. Con una etiqueta, comprueba que coincida con `version-name` y crea un borrador de la versión en GitHub, con la descripción que genera `scripts/releaseNotes.sh`.

### Probar en una sesión anidada

```bash
# GNOME 49 y 50 (paquete mutter-dev-bin)
dbus-run-session gnome-shell --devkit --wayland

# GNOME 45 a 48
dbus-run-session -- gnome-shell --nested --wayland
```

Los errores se ven con `journalctl -f -o cat /usr/bin/gnome-shell | grep widget-manager`.

### Añadir un widget

1. Crea la clase en `widgets/`, heredando de `BaseWidget`. El modelo elegido está en `this.variant`.
2. Regístrala en `widgets/index.js`.
3. Añade su entrada a `core/widgetCatalog.js`. El primer modelo de `variants` es el de por defecto.
4. Dibuja un boceto por modelo en `core/previewSketches.js`; las pruebas fallan si falta alguno.
5. Traduce los textos nuevos.

Los dibujos con Cairo están en `shell/drawing.js` y sus cálculos, en `core/widgetGraphics.js`.

### Traducir

Los textos se escriben en español dentro de `_('...')`, o de `` _`...` `` si llevan valores. En constantes de módulo se marcan con `N_('...')` y se traducen al usarlos. La traducción al inglés va en `core/locales/en.js`; una prueba falla si falta alguna.

Para otro idioma, crea su diccionario en `core/locales/` y regístralo en `core/i18n.js`.

### Publicar una versión

Los pasos están en el [README](README.md#-contribuciones-). Si no se sube `version-name`, «Buscar actualizaciones» no detecta la versión nueva, aunque «Actualizar» descarga igualmente lo que haya en `main`.

## Limitaciones y API privadas

Estas partes dependen de detalles internos de GNOME o del dock, que pueden cambiar en futuras versiones:

| Parte | Dependencia |
|---|---|
| Capa de widgets | `Main.layoutManager._backgroundGroup`, la única capa entre el fondo y las ventanas |
| Agenda | `_calendar._eventSource` del menú de la fecha, que solo tiene cargado el mes que muestra |
| Separación e icono del dock | Selectores `#dashtodockContainer`, `#dash` y `.show-apps-icon` |
| Islas junto al dock | Posición de `#dash` y franja que reserva el dock |
| Contribuciones de GitHub | HTML del calendario público, que no es una API documentada |

Además de las [limitaciones de uso](README.md#limitaciones):

- Con el dock pegado al borde, la separación deja una franja vacía.
- Un icono del tema elegido para el lanzador conserva sus colores originales.
- En modo libre, un widget añadido desde preferencias aparece en el primer hueco de la rejilla y puede quedar sobre otro; basta con moverlo.
- El cálculo solar tiene una precisión de un par de minutos, y la fase lunar, de unas horas.
