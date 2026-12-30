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
- Al abrir el programa aparece la barra, por defecto arriba y centrada, con un botón por sección (Inicio, Comercio, Naves, Blueprints, Misiones, Minería, **Firma**, Eventos), **⚙ Ajustes** y **✕ Ocultar**.
- Pulsa un botón y se abre el panel con esa sección; vuelve a pulsarlo para cerrarlo. El botón de la sección abierta se ilumina.
- **Arrástrala** con el ratón para dejarla donde quieras.
- La barra no le quita el foco al juego cuando pulsas sus botones.

## Identificar un mineral por su firma
Al escanear una roca sale un número sobre ella (por ejemplo `15.360`). Pulsa **Firma** en la barra (o `Ctrl+Alt+8`), escribe ese número, con o sin punto o coma, y te dice **qué mineral es**, de qué tamaño es la roca (×1, ×2, ×3…) y **dónde aparece más**. Guarda las últimas firmas que has consultado.
Si varios minerales pueden dar el mismo número, salen todos, empezando por los de roca más pequeña. También está en la web: **Minería → Por firma**.

## Tiempo de llegada del salto cuántico
Durante un salto, el HUD escribe la **distancia al destino** bajo el marcador (por ejemplo `27.9Gm`) y esa distancia **baja de forma continua**. El overlay la lee de la pantalla cada poco, mide a qué ritmo baja y pone en la barra el tiempo que falta: `⏱ 1:42 · 15,30 Gm`.
- **Qué muestra:** mientras el motor acelera pone `⏱ calculando…` (el tiempo sería falso). En crucero y, sobre todo, **al frenar**, da el tiempo. Se apaga solo al llegar o si deja de verse la distancia.
- **Activarlo:** ⚙ → *Salto cuántico: tiempo de llegada*, o `Ctrl+Alt+E`. Viene desactivado para que no capture la pantalla sin que lo pidas.
- **Probarlo:** fija un destino en el mapa y mira hacia él para que se vea la distancia bajo el marcador. En los ajustes pulsa **Probar ahora**: enseña el recorte que lee y lo que reconoce. Si no la encuentra, comprueba que el texto cae dentro de la imagen o ajusta la **zona de lectura** (en % de la pantalla).
- **No necesita Internet** ni ningún otro programa: el lector es propio (`hudreader.js`) y usa muestras de la letra del HUD (`hudfont.json`) sacadas de grabaciones del juego a **2560×1440 en Borderless**. Con otra resolución o escala de interfaz la letra cambia de tamaño y habría que recalibrarlo con una grabación (Ctrl+Alt+P).
- Solo **mira píxeles de la pantalla**, como una captura; no toca el juego.
- Es una estimación: se apoya en el ritmo de bajada de los últimos segundos y en cómo frena el motor (medido en un salto real).

## Sin tener que salir del juego (sin Alt+Tab)
Mientras pilotas, el juego **captura el ratón**, así que no se puede hacer clic en nada. Por eso:
- Al abrir una sección con su atajo (`Ctrl+Alt+1` … `7`) o con el botón de la barra, **el panel toma el foco**: el juego suelta el cursor y puedes hacer clic y escribir enseguida.
- Para volver al juego, **oculta el panel** (el mismo atajo otra vez, el botón **✕** del panel o `Ctrl+Alt+Espacio`) y el foco vuelve al juego. Si no volviera, haz clic en la ventana del juego.
- `Ctrl+Alt+Espacio` también sirve para dar el ratón al panel que ya tienes abierto sin cambiar de sección.
- Si prefieres solo mirar y que el ratón siga en el juego, activa **Clic a través** (`Ctrl+Alt+J`): el panel no toma el foco ni recibe clics.
- Se puede desactivar el comportamiento en ⚙ → Panel → *Al abrir una sección, dar el ratón al panel*.

Si aun así tienes que hacer Alt+Tab para ver el overlay:
1. **El juego va en pantalla completa exclusiva.** Cámbialo a *Borderless / ventana sin bordes*; si no, el juego dibuja encima de todo.
2. **El juego o el RSI Launcher se ejecutan como administrador.** Ejecuta también el overlay como administrador (clic derecho sobre el `.exe` → *Ejecutar como administrador*); Windows impide que un programa normal tome el foco o reciba teclas mientras una ventana con más permisos está delante.
3. **Los atajos no responden.** Mira ⚙ → Atajos: si alguno está en rojo lo usa otro programa; cámbialo.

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
| `Ctrl+Alt+8` | **Firma**: abre Minería lista para escribir el número del escáner |
| `Ctrl+Alt+Espacio` | Dar el ratón al panel / soltarlo (vuelve al juego) |
| `Ctrl+Alt+E` | Activar / desactivar la lectura del salto (tiempo de llegada) |
| `Ctrl+Alt+P` | Grabar muestras del HUD |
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
