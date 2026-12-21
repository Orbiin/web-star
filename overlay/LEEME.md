# SC HUB Overlay

Programa para **Windows** que pone una **barra** siempre visible sobre el juego. Cada botón de la barra abre
esa sección de SC HUB en un **panel** que aparece encima del juego. Todo se configura a tu gusto desde el icono **⚙**.

Son ventanas normales de Windows: **no se inyecta nada en el juego ni se lee su memoria**.

## Requisito importante
Star Citizen debe ir en **ventana sin bordes** (*Borderless windowed*): Opciones → Gráficos → Modo de ventana.
En pantalla completa exclusiva el juego dibuja encima de todo y ni la barra ni el panel se ven.

## Cómo conseguirlo
1. En GitHub: **Actions → Construir el overlay (Windows) → Run workflow**. Tarda unos 3-5 minutos.
2. Descarga `SC-HUB-Overlay.exe` desde **Releases → SC HUB Overlay**.
3. Ejecútalo. Windows puede avisar con *"SmartScreen protegió su PC"* porque el programa no está firmado: **Más información → Ejecutar de todas formas**.

## La barra
- Al abrir el programa aparece la barra, por defecto arriba y centrada, con un botón por sección (Inicio, Comercio, Naves, Blueprints, Misiones, Minería, Eventos), **⚙ Ajustes** y **✕ Ocultar**.
- Pulsa un botón y se abre el panel con esa sección; vuelve a pulsarlo para cerrarlo. El botón de la sección abierta se ilumina.
- **Arrástrala** con el ratón para dejarla donde quieras.
- La barra no le quita el foco al juego cuando pulsas sus botones.

## Ajustes (⚙, o `Ctrl+Alt+S`)
Todo se aplica al momento y se guarda solo.
- **Barra:** posición (arriba, abajo, izquierda, derecha o libre), alineación, orientación, tamaño (compacto, normal, grande), mostrar u ocultar los nombres, opacidad, **color de acento**, atenuarla cuando no tienes el ratón encima y si aparece al arrancar.
- **Botones:** elige cuáles se muestran y en qué orden.
- **Panel:** a qué lado aparece (o libre), ancho, alto, opacidad, zoom del texto y *clic a través*.
- **Atajos de teclado:** pulsa en uno y teclea la combinación nueva. Si otro programa ya la usa, se marca en rojo.
- **General:** iniciar con Windows, dirección de la web y restaurar valores de fábrica.

## Atajos por defecto (funcionan con el juego en primer plano)
| Atajo | Acción |
|---|---|
| `Ctrl+Alt+H` | Mostrar / ocultar la barra |
| `Ctrl+Alt+S` | Abrir los ajustes |
| `Ctrl+Alt+1` … `7` | Abrir Inicio, Comercio, Naves, Blueprints, Misiones, Minería, Eventos |
| `Ctrl+Alt+J` | Clic a través: el ratón atraviesa el panel y llega al juego |
| `Ctrl+Alt+↑` / `↓` | Panel menos / más transparente |
| `Ctrl+Alt+R` | Recargar el panel |

El panel tiene su propia barrita con atrás, inicio, recargar, tamaño del texto, transparencia, clic a través y cerrar. Se mueve arrastrándola y se redimensiona por los bordes.
El icono junto al reloj (bandeja del sistema) tiene un menú con las mismas opciones. Si un atajo está ocupado al arrancar, se abren los ajustes solos para que lo cambies.

## Cosas a saber
- Carga la web publicada, así que **se actualiza sola**: no hace falta reconstruir el programa cuando cambias la web.
- Tiene **su propio almacenamiento**, separado de tu navegador: lo que marques como blueprint desbloqueado aquí no aparece en Chrome, y al revés.
- Los ajustes están en `%APPDATA%\sc-hub-overlay\settings.json` (también: bandeja → *Abrir carpeta de ajustes*).
- Cerrar el panel con Alt+F4 solo lo oculta. Para salir del todo: bandeja → **Salir**, o ⚙ → *Salir del overlay*.
