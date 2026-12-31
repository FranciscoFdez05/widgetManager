### Instalación

- **Paquete:** descarga `WidgetManager-@VERSION@-gnome-shell.zip`, ejecuta `gnome-extensions install --force WidgetManager-@VERSION@-gnome-shell.zip`, cierra sesión, vuelve a entrar y activa la extensión con `gnome-extensions enable widget-manager@francisco`. Hace falta GNOME Shell 45 a 50 (Ubuntu 24.04 o posterior).
- **Desde el repositorio:** si quieres usar el botón «Actualizar» de las preferencias, clona el repositorio y ejecuta `bash scripts/install.sh`. Con el paquete ese botón queda desactivado.
- Para comprobar la descarga, baja también `SHA256SUMS` y ejecuta `sha256sum -c SHA256SUMS` en la misma carpeta.
