# Mengenlehreuhr

Relojes de Berlín y binario para GNOME, con temporizador y temas personalizables.

Extensión para GNOME Shell 46–50. Conserva los ajustes de las versiones anteriores.

## Actualizar

Desde la carpeta que contiene el ZIP, ejecuta el siguiente comando. Cierra sesión y vuelve a entrar para cargar la actualización.

```bash
gnome-extensions install --force ./berlin-clock-1.2.0.zip
```

Si la extensión estaba desactivada, actívala al volver a entrar.

```bash
gnome-extensions enable berlin-clock@vanlinux.local
```

## Usar el reloj

- El icono del panel de GNOME da acceso al tipo de reloj, los temas, la esquina, la capa, el tamaño y la opacidad.
- En el menú del icono, **Apagar reloj** oculta el reloj y detiene sus actualizaciones periódicas. Para volver a usarlo, abre el mismo menú y elige **Encender reloj**. Esta preferencia se conserva al iniciar sesión.
- Si apagas el reloj durante una cuenta regresiva, la hora de finalización queda guardada. No hay aviso mientras está apagado. Al encenderlo, el aviso verde aparecerá si el plazo ya terminó. También puedes cancelar la cuenta desde el menú.
- El reloj de Berlín actualiza la luz de segundos una vez por segundo. El binario actualiza la hora cada minuto cuando no hay un temporizador activo. Durante una cuenta regresiva se actualiza el tiempo restante una vez por segundo.
- En **Capa**, elige **Siempre por encima** para mantenerlo visible sobre las ventanas o **Siempre por debajo** para colocarlo en el escritorio. Si una ventana cubre el reloj, usa **Configurar temporizador** desde el panel.
- En **Tamaño**, **Mini** y **Compacto** ocupan menos espacio que **Pequeño**. La opacidad se ajusta del 10 al 100 %.
- **Tema del reloj** guarda una elección independiente para cada reloj.

## Temporizador

Haz clic en cualquiera de los relojes. Escribe `5` para cinco minutos, `0:30` para treinta segundos o `1:15:00` para una hora y quince minutos. Durante la cuenta regresiva, el reloj sigue dando la hora y muestra el tiempo restante debajo. Al terminar, el reloj y el icono del panel parpadean en verde hasta que confirmes el aviso. Haz clic en el reloj o elige **Detener parpadeo** en el panel.

Puedes reiniciar la cuenta haciendo clic otra vez en el reloj o cancelarla desde el panel. La cuenta usa la hora de finalización guardada, por lo que el tiempo sigue transcurriendo durante la suspensión.

## Reloj binario

En horizontal, la fila de arriba indica las horas y la de abajo los minutos. En vertical, la columna izquierda indica las horas y la derecha los minutos. Las luces valen 32, 16, 8, 4, 2 y 1, de izquierda a derecha o de arriba abajo. Suma las luces encendidas en cada grupo para leer la hora en formato de 24 horas.

Descarga [berlin-clock-1.2.0.zip](https://github.com/VanLinux/Mengenlehreuhr/raw/refs/heads/main/berlin-clock-1.2.0.zip) e instálalo con el comando indicado arriba.
