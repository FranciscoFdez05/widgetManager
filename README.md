<p align="center">
	<a href="README.md"><img src="https://img.shields.io/badge/Espa%C3%B1ol-238636?style=for-the-badge" alt="Español (idioma actual)" /></a>
	<a href="README.en.md"><img src="https://img.shields.io/badge/English-30363D?style=for-the-badge" alt="Read in English" /></a>
</p>

<h1 align="center">Widget Manager</h1>

<p align="center">
	<a href="https://github.com/FranciscoFdez05/widgetManager/releases/latest"><img src="https://img.shields.io/badge/versi%C3%B3n-0.7.0-3DDC97" alt="Versión 0.7.0" /></a>
	<a href="https://github.com/FranciscoFdez05/widgetManager/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/FranciscoFdez05/widgetManager/ci.yml?branch=main&label=CI&logo=github" alt="Estado del CI" /></a>
	<a href="LICENSE"><img src="https://img.shields.io/badge/licencia-GPL--3.0--or--later-blue" alt="Licencia GPL-3.0-or-later" /></a>
</p>

<p align="center">
	<img src="https://img.shields.io/badge/Linux-compatible-E95420" alt="Compatible con Linux" />
	<img src="https://img.shields.io/badge/GNOME%20Shell-45%20a%2050-4A86CF" alt="GNOME Shell 45 a 50" />
	<img src="https://img.shields.io/badge/JavaScript-GJS-F7DF1E" alt="JavaScript sobre GJS" />
	<img src="https://img.shields.io/badge/Node.js-22-5FA04E" alt="Node.js 22 para las pruebas" />
</p>

Widget Manager es una extensión de GNOME Shell para Ubuntu que coloca widgets en el escritorio, sobre una rejilla o en posición libre. También personaliza la barra superior, añade un menú de aplicaciones y edita el Ubuntu Dock. Todo se configura desde una sola ventana de preferencias, sin instalar ArcMenu, Dash to Panel ni otras extensiones.

> [!NOTE]
> Widget Manager es un proyecto independiente. No es un producto oficial de GNOME ni de Canonical (Ubuntu) ni está respaldado por ellos.

## ✨ Características ✨

### Widgets

Hay 16 tipos, cada uno con 5 o 6 modelos de presentación. Fuera del modo edición responden al clic:

| Widget | Qué muestra | Al pulsar |
|---|---|---|
| Reloj | Hora y fecha, con segundos opcionales | Abre GNOME Relojes |
| Calendario | Mes, semana, progreso del año o agenda con tus eventos | Abre GNOME Calendario |
| Notas rápidas | Texto libre y número de palabras | Abre el editor de la nota |
| Monitor del sistema | CPU, RAM y disco; opcionales, temperatura de la CPU, red y GPU (solo AMD) | Abre el Monitor del sistema |
| Multimedia | Carátula, título, artista y progreso de cualquier reproductor MPRIS | Botones de anterior, reproducir o pausar y siguiente; la tarjeta trae el reproductor al frente |
| Tiempo | Temperatura, estado, máxima, mínima y previsión por horas | Abre GNOME Tiempo o, si no está, la previsión en yr.no |
| Sol y luna | Próxima salida o puesta del sol y fase lunar | Igual que el widget del tiempo |
| Noticias (RSS) | Últimas entradas de varios feeds RSS o Atom | Abre la noticia en el navegador |
| Contribuciones GitHub | Total del último año, rachas y mapa de calor | Abre el perfil |
| Pomodoro | Trabajo y descansos, con notificación | Inicia o pausa |
| Reloj mundial | Hora en varias zonas horarias | Abre GNOME Relojes |
| Tareas | Lista con casillas que se marcan desde el escritorio | Abre el editor de la lista |
| Batería y dispositivos | Batería del portátil, ratón, teclado, auriculares... | - |
| Cuenta atrás | Tiempo que falta para una fecha o que ha pasado desde ella | - |
| Marco de fotos | Imágenes de una carpeta, que rotan solas | Pasa a la siguiente |
| Script propio | Salida de un comando tuyo cada cierto tiempo | Vuelve a ejecutarlo |

### Escritorio

- **Colocación** en rejilla, sin solapes, o libre, al píxel. Cada widget recuerda su posición en los dos modos.
- **Modo edición** para mover, redimensionar desde cualquier borde, alinear y duplicar con el ratón o el teclado, y deshacer hasta 50 cambios.
- **Varios monitores**, cada uno con su rejilla.
- **Apariencia** común o propia de cada widget. Los colores se eligen a mano o siguen el estilo y el acento de GNOME.
- **Perfiles de disposición** que se cambian a mano o solos, por horario o por número de monitores.
- **Copia de seguridad** de toda la configuración en un fichero.
- **Consumo contenido:** los widgets se pausan mientras una aplicación a pantalla completa los tapa y se refrescan al despertar el equipo o al volver la red.

### Barra, menú y dock

- **Barra superior:** pegada o en bloque flotante, color y transparencia (también dinámica, según las ventanas), islas con fondo propio, elementos visibles y vista previa en vivo.
- **Menú de aplicaciones:** 24 diseños inspirados en ArcMenu, con código propio, buscador, accesos rápidos y botones de sesión.
- **Dock:** edita los ajustes del propio Ubuntu Dock y añade separación del borde, icono propio del lanzador e islas con tiempo, CPU, RAM, disco, red, batería y hora.

La interfaz está en español e inglés, según el idioma del sistema (inglés para los demás).

## 🖥 Requisitos

### Para usarlo

GNOME Shell 45 a 50. Estas son las versiones de Ubuntu que lo incluyen:

| Ubuntu | GNOME Shell |
|---|---|
| 24.04 LTS | 46 |
| 24.10 | 47 |
| 25.04 | 48 |
| 25.10 | 49 |
| 26.04 LTS | 50 |

Ubuntu 22.04 y anteriores no son compatibles: usan otro sistema de módulos.

La instalación necesita `glib-compile-schemas` (paquete `libglib2.0-bin`). Lo siguiente es opcional y completa algunas funciones:

| Componente | Para qué se usa | Paquete |
|---|---|---|
| Ubuntu Dock o Dash to Dock, activado | Página Dock, dock flotante e islas junto al dock | `gnome-shell-extension-ubuntu-dock` |
| GNOME Tiempo con una ubicación | Ubicación del tiempo junto al dock (si falta, se usa la zona horaria) y clic en el widget del tiempo | `gnome-weather` |
| GNOME Calendario o Evolution | Clic en el widget de calendario | `gnome-calendar` |
| Herramienta de preferencias | `gnome-extensions prefs` | `gnome-shell-extension-prefs` |
| git y el clon del repositorio | Botón «Actualizar» | `git` |
| Reproductor con MPRIS | Widget multimedia (Rhythmbox, Spotify, Firefox, VLC...) | El que prefieras |
| Conexión a internet | Tiempo, sol y luna, noticias y GitHub | - |

GNOME Tiempo y GNOME Calendario también valen instalados como flatpak.

### Para desarrollarlo

- Node.js 22, la versión del CI, para las pruebas. Con Node.js 20 no funcionan. No hay dependencias de npm.
- `glib-compile-schemas` y `gnome-extensions` para compilar el esquema y empaquetar.

## 📦 Guía de instalación ⚙

### Instalar desde el repositorio

1. Comprueba que tienes GNOME Shell 45 a 50:

   ```bash
   gnome-shell --version
   ```

2. Instala lo necesario. En Ubuntu, casi todo viene de serie:

   ```bash
   sudo apt update
   sudo apt install git libglib2.0-bin gnome-shell-extension-prefs
   ```

3. Clona el repositorio:

   ```bash
   git clone https://github.com/FranciscoFdez05/widgetManager.git
   cd widgetManager
   ```

4. Instala la extensión para tu usuario, sin `sudo`. Al terminar, el script indica qué componentes opcionales faltan:

   ```bash
   bash scripts/install.sh
   ```

5. Cierra sesión y vuelve a entrar. En una sesión Xorg basta con `Alt+F2`, escribir `r` y pulsar Intro.

6. Activa la extensión y abre las preferencias:

   ```bash
   gnome-extensions enable widget-manager@francisco
   gnome-extensions prefs widget-manager@francisco
   ```

Conserva la carpeta clonada: el botón «Actualizar» la necesita. Si la mueves, vuelve a instalar desde la nueva ubicación.

### Instalar desde el paquete

Sin clonar nada: descarga el zip de la [última versión](https://github.com/FranciscoFdez05/widgetManager/releases/latest) y, en la carpeta de la descarga, ejecuta:

```bash
gnome-extensions install --force WidgetManager-*-gnome-shell.zip
```

Después, sigue los pasos 5 y 6 del apartado anterior. Con el paquete, el botón «Actualizar» queda desactivado: para actualizar, instala el zip nuevo de la misma forma.

### Completar los componentes opcionales

La forma más fácil es **Preferencias > General > Dependencias**, que muestra el estado de cada uno e instala lo que falta pidiendo la contraseña con el diálogo de GNOME. Desde la terminal:

```bash
bash scripts/install.sh check   # comprueba sin cambiar nada
bash scripts/install.sh deps    # instala con apt lo que falte
```

La ciudad de GNOME Tiempo se añade a mano en esa aplicación. Si instalas el dock, cierra sesión y vuelve a entrar.

### Actualizar

Desde **Preferencias > General > Actualizaciones**, con «Buscar actualizaciones» y «Actualizar», o desde la carpeta clonada:

```bash
bash scripts/install.sh update
```

Después, cierra sesión y vuelve a entrar. La configuración se conserva. El script no actualiza si hay cambios locales en el clon o si la rama no sigue a una remota.

### Crear el paquete desde el código

La extensión es JavaScript y no se compila; solo se empaqueta:

```bash
bash scripts/install.sh pack
```

El resultado queda en `dist/widget-manager@francisco.shell-extension.zip`.

### Desinstalar

```bash
bash scripts/install.sh uninstall
```

La configuración se conserva. Para borrarla también:

```bash
dconf reset -f /org/gnome/shell/extensions/widget-manager/
```

## 📋 Guía de uso 🕹

Los nombres de páginas y botones se escriben como aparecen en la aplicación, que no usa tildes.

### Primeros pasos

1. Al activar la extensión aparecen cuatro widgets: reloj, calendario, notas y monitor del sistema.
2. En **Preferencias > Widgets**, abre «Anadir widget», elige un tipo y pulsa el modelo que quieras.
3. En esa misma página, despliega cada widget para cambiar su modelo, su tarjeta y sus opciones (ciudad, feeds, usuario, zonas horarias...).
4. Pulsa `Super+Alt+W` para entrar en el modo edición, coloca los widgets y termina con `Esc` o «Terminar».
5. La barra superior y el menú de aplicaciones están desactivados al principio. Actívalos con «Personalizar la barra superior» (página **Barra superior**) y «Mostrar el menu» (página **Menu**).

### Atajos

| Atajo | Acción |
|---|---|
| `Super+Alt+W` | Entrar o salir del modo edición |
| `Super+Alt+Espacio` | Abrir o cerrar el menú de aplicaciones |

En modo edición, tras pulsar un widget:

| Tecla | Acción |
|---|---|
| Flechas | Mover una celda, o 10 px en modo libre |
| `Mayús` + flechas | Cambiar el tamaño |
| `Ctrl+D` | Duplicar |
| `Supr` | Eliminar |
| `Ctrl+Z` | Deshacer |
| `Ctrl+Mayús+Z` o `Ctrl+Y` | Rehacer |
| `Esc` | Terminar |

El menú de cada widget, en su esquina superior derecha, permite cambiar el modelo, la tarjeta y el tamaño, alinearlo, duplicarlo, llevarlo a otro monitor o eliminarlo.

### Ajustes principales

| Página | Ajuste | Por defecto |
|---|---|---|
| Widgets | Colocación | Rejilla |
| General | Tamaño de celda | 48 px |
| General | Separación entre celdas | 8 px |
| General | Margen con los bordes | 8 px |
| General | Monitor principal de los widgets | El del sistema (`-1`) |
| Apariencia | Colores | Elegidos a mano |
| Apariencia | Opacidad del fondo | 0,85 |
| Apariencia | Radio de las esquinas | 18 px |
| Apariencia | Reloj de 24 horas | Activado |
| Apariencia | Primer día de la semana | Lunes |
| Barra superior | Personalizar la barra superior | Desactivado |
| Menu | Mostrar el menú | Desactivado |
| Menu | Diseño | Categorías con iconos y accesos (`classic`) |
| Dock | Separación del borde | 0 px |
| Dock | Información junto al dock | Ningún indicador |

La [referencia de configuración](DOCUMENTACION.md#configuración) incluye todas las claves con su rango.

### Script propio

El widget **Script propio** ejecuta el comando con `/bin/sh` y tu usuario, con un máximo de 15 segundos y 16 KB de salida. Está apagado hasta que activas «Permitir que se ejecute». Al importar una disposición o una copia de seguridad, los scripts entran siempre apagados: revisa el comando antes de activarlo.

### Privacidad

Los widgets solo se conectan a Open-Meteo, a los feeds que configures, a `github.com` y a las direcciones de las carátulas que indique tu reproductor. No hace falta ninguna cuenta ni clave, y solo se envía lo que tú configuras: la ciudad y el usuario de GitHub.

### Limitaciones

- Los iconos del escritorio de Ubuntu (*Desktop Icons NG*) pueden quedar por encima de los widgets y capturar sus clics. Falta comprobarlo en Ubuntu 26.04.
- Si otra extensión modifica la barra superior (Just Perfection, Blur my Shell), los ajustes pueden pisarse.
- Las islas junto al dock solo aparecen con el dock abajo, siempre visible y en bloque.
- El uso de la GPU solo se lee con el controlador `amdgpu`; con Intel y NVIDIA se muestra `n/d`.
- La agenda solo conoce el mes que muestra el menú de la fecha de GNOME: a final de mes pueden faltar los últimos días.
- El marco de fotos no aplica la rotación EXIF ni lee subcarpetas.

El resto de detalles técnicos está en [Limitaciones y API privadas](DOCUMENTACION.md#limitaciones-y-api-privadas).

### Problemas frecuentes

| Problema | Solución |
|---|---|
| La extensión no aparece en la lista | Cierra sesión y vuelve a entrar; compruébalo con `gnome-extensions list \| grep widget-manager` |
| Aparece, pero no se activa | `gsettings get org.gnome.shell disable-user-extensions` debe devolver `false`; si devuelve `true`, ejecuta `gsettings set org.gnome.shell disable-user-extensions false` |
| No sé si está activa | `gnome-extensions info widget-manager@francisco` debe mostrar `ACTIVE` o `ENABLED` |
| El teclado no responde en modo edición | Pulsa antes un widget para dar el foco al escritorio, o usa la barra inferior |
| «Actualizar» está desactivado | No se encuentra el clon: vuelve a instalar desde la carpeta clonada |
| GitHub muestra «Sin datos de GitHub» | Comprueba el usuario y la conexión; también ocurre si GitHub cambia su página pública |

Para ver los errores de la extensión:

```bash
journalctl -f -o cat /usr/bin/gnome-shell | grep widget-manager
```

### Documentación

- [Documentación completa](DOCUMENTACION.md)
- [Historial de cambios](CHANGELOG.md)

## 🤝 Contribuciones 🤝

Los errores y las propuestas van en las [incidencias del repositorio](https://github.com/FranciscoFdez05/widgetManager/issues). Para cambios de código, crea una rama y abre un pull request contra `main`.

Antes de enviarlo deben pasar las pruebas y la comprobación de sintaxis:

```bash
npm test
npm run check
```

El CI ejecuta lo mismo, valida el esquema de ajustes, crea el paquete y lo prueba en un GNOME Shell sin pantalla. Los textos visibles nuevos necesitan su traducción al inglés: una prueba falla si falta.

Para publicar una versión:

1. Sube `version-name` en `metadata.json` y `version` en `package.json`.
2. Añade los cambios a `CHANGELOG.md`, con el título `## X.Y.Z - fecha`, y actualiza la insignia de versión de los dos README.
3. Sube los cambios a `main`. Desde ese momento, «Buscar actualizaciones» detecta la versión nueva.
4. Sube la etiqueta `vX.Y.Z`, igual que `version-name`. El CI crea un borrador en GitHub con el zip, `SHA256SUMS` y los cambios de `CHANGELOG.md`.
5. Revisa el borrador y publícalo.

La [guía de desarrollo](DOCUMENTACION.md#desarrollo) explica cómo añadir widgets e idiomas y probar en una sesión anidada.

## 📜 Licencia

[GPL-3.0-or-later](LICENSE).

GNOME, Ubuntu, GitHub y el resto de nombres mencionados pertenecen a sus propietarios. Los diseños del menú se inspiran en [ArcMenu](https://gitlab.com/arcmenu/ArcMenu), sin usar su código. Los datos del tiempo son de [Open-Meteo](https://open-meteo.com/).

---

<p align="center">Developed with ❤ by <a href="https://github.com/FranciscoFdez05">Francisco</a></p>
