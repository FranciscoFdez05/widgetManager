# Historial de cambios

Cambios de Widget Manager por versión. La 0.7.0 es la primera publicada en GitHub; las anteriores no tienen etiqueta y sus fechas son las de sus commits.

## 0.7.0 - 2026-12-31

### Cambiado

- La interfaz se muestra en inglés si el idioma del sistema no es el español. Antes estaba siempre en español.
- Los perfiles pueden guardar también la apariencia, la barra superior, el menú y el dock. Antes solo guardaban los widgets; los perfiles que ya tengas siguen funcionando igual.
- El monitor elegido en «General» pasa a ser el principal de los widgets, y los demás monitores tienen su propia rejilla. Antes solo podía haber widgets en uno.

### Añadido

- Widget de tareas: una lista con casillas que se marcan desde el escritorio.
- Widget de batería y dispositivos: carga del portátil y de ratones, teclados o auriculares.
- Widget de cuenta atrás: tiempo que falta para una fecha o que ha pasado desde ella.
- Widget de marco de fotos: rota las imágenes de una carpeta, en orden o al azar.
- Widget de script propio: muestra la salida de un comando tuyo cada cierto tiempo. Está apagado hasta que lo permites y, al importar una disposición o una copia de seguridad, los scripts entran siempre apagados.
- Modelo «Agenda» en el calendario, con los eventos de los próximos siete días de los calendarios de GNOME.
- Temperatura de la CPU, red y GPU (solo AMD) en el monitor del sistema. Se activan en las opciones del widget.
- Widgets en varios monitores: se llevan de uno a otro desde el menú de cada widget.
- Deshacer y rehacer hasta 50 cambios de la disposición, con `Ctrl+Z` y `Ctrl+Mayús+Z` o desde la barra inferior del modo edición.
- Teclado en el modo edición: flechas para mover, `Mayús` y flechas para cambiar el tamaño, `Supr` para eliminar y `Esc` para terminar.
- Duplicar un widget con su configuración, desde su menú o con `Ctrl+D`.
- Cambio automático de perfil por horario o por número de monitores. Antes de cambiar se guarda la disposición actual, para no perder notas ni tareas.
- Copia de seguridad de toda la configuración en un fichero, que se exporta e importa desde las preferencias. No incluye los ajustes propios del Ubuntu Dock.
- Colores de las tarjetas según el estilo claro u oscuro de GNOME y, desde GNOME 47, según su color de acento.
- Paquete zip en GitHub, que se instala sin clonar el repositorio.
- Documentación completa y README, en español e inglés, y fichero de licencia GPL-3.0.

### Corregido

- Los widgets de tiempo y de sol y luna, y el tiempo junto al dock, no llegaban a mostrar datos porque usaban una función que GNOME Shell no tiene.
- Las preferencias se quedaban bloqueadas unos 10 segundos al abrirse y no detectaban el dock, así que tampoco se podía activar ni desactivar desde ellas.
- Los atajos de teclado aparecían en blanco en las preferencias.

## 0.6.1 - 2026-12-08

### Añadido

- Estado de las dependencias en las preferencias, con instalación guiada.
- Órdenes `check` y `deps` en `scripts/install.sh`.

### Corregido

- Los iconos de la barra lateral del menú quedan centrados.

## 0.6.0 - 2026-12-08

### Añadido

- Los widgets se refrescan al volver de una suspensión o al recuperar la red, y se pausan con una aplicación a pantalla completa.

### Cambiado

- La rejilla ocupa el área de trabajo de borde a borde.
- Los anillos del monitor del sistema solo se repintan si cambia el porcentaje.

### Corregido

- Los widgets ya no se recrean si la rejilla no cambia.
- El espacio en disco se consulta sin bloquear GNOME Shell.
- Un fallo al activar una pieza no impide activar las demás.
- El estilo de la barra se vuelve a aplicar si otra extensión lo cambia.
- La ventana de Desktop Icons NG ya no cuenta como ventana junto a la barra.

## 0.5.0 - 2026-12-08

### Añadido

- Islas de información a los lados del Ubuntu Dock.
- Modelo de anillos en vertical para el monitor del sistema.

### Cambiado

- La rejilla se centra en el área de trabajo.
- Los diseños tradicionales y modernos del menú se recolocan según los de ArcMenu.
- Las preferencias del menú, la barra superior y el dock pasan a subpáginas.

## 0.4.0 - 2026-12-08

### Añadido

- Más modelos para todos los widgets.
- 24 diseños del menú de aplicaciones, con lugares del usuario y carpetas de GNOME.
- Islas configurables en la barra superior.

## 0.3.0 - 2026-12-08

### Añadido

- Bocetos de los modelos de widget y de los diseños del menú.
- Vista previa en vivo de la barra superior.
- Redimensionado desde cualquier borde o esquina, con una silueta que indica si cabe.

## 0.2.0 - 2026-12-08

### Añadido

- Modelos y estilos de tarjeta para cada widget.
- Colocación libre, con solapes y orden de apilado.
- Actualización desde GitHub en las preferencias.
- Interruptor para mostrar u ocultar el dock.
- Dock flotante e icono propio del lanzador de aplicaciones.
- Instrucciones de instalación paso a paso.

### Cambiado

- Aplicaciones alternativas al pulsar los widgets.

## 0.1.0 - 2026-12-07

### Añadido

- Primera versión: rejilla de escritorio con 11 widgets, perfiles de disposición y preferencias de la barra superior, el menú de aplicaciones y el Ubuntu Dock.
- Scripts de instalación y empaquetado, y pruebas con Node.js.
