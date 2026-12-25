# SC HUB

Web privada y **no oficial** para consultar datos de Star Citizen en un solo sitio:
comercio, naves, blueprints, misiones, minería y guías de eventos.
Se publica con GitHub Pages y se actualiza sola.

> Star Citizen es una marca de Cloud Imperium Rights LLC. Este proyecto no está afiliado a ella.

## Qué hay en la web

| Página | Para qué sirve | De dónde salen los datos |
|---|---|---|
| Inicio | Mejor ruta, evento activo, naves baratas, estado de los datos y buscador | Todo lo demás |
| Comercio | Rutas, vender mi carga, comprar | UEX Corp |
| Naves | Precios, estadísticas y cambio de componentes | UEX Corp + Star Citizen Wiki API |
| Blueprints | Materiales, tiempos, qué misión da cada plano y cuáles tienes (se pueden marcar desde el `Game.log`) | Star Citizen Wiki API |
| Misiones | Misiones que dan plano, reputación necesaria | Star Citizen Wiki API |
| Minería | Dónde aparece cada mineral, probabilidad y calidad, e **identificar un mineral por la firma** del escáner | Star Citizen Wiki API |
| Eventos | Guías escritas por nosotros | Archivos de `web/guias` |

## Overlay dentro del juego (Windows)
En `overlay/` hay un programa que abre esta web encima del juego con un atajo de teclado (`Ctrl+Alt+H`). Se construye desde GitHub (**Actions → Construir el overlay (Windows)**) y se descarga de **Releases**. Instrucciones, atajos y requisitos en `overlay/LEEME.md`.

## Cuándo se actualiza

- **Precios de comercio:** cada 15 minutos (GitHub puede retrasarlo unos minutos).
- **Naves, blueprints, misiones y minería:** solo cuando sale un **parche nuevo**. El recolector detecta la versión LIVE y, si cambió, vuelve a descargar. La primera descarga completa tarda unos **30-40 minutos** y, mientras dura, las actualizaciones de precios esperan en cola.
- **Después de un parche:** los precios de naves se refrescan cada 6 horas durante 3 días (UEX tarda en actualizar los suyos). Lo de la wiki no.
- **Guías de eventos:** al guardar un cambio en `web/guias`.

Cada dato de precio muestra su antigüedad (verde, ámbar o rojo): los precios los suben jugadores a UEX, así que cuanto más viejo, menos fiable.

## Tareas habituales

### Añadir o editar una guía de evento
1. En GitHub abre `web/guias` → **Add file → Create new file**.
2. Nombre: `nombre-del-evento.md` (sin espacios ni tildes).
3. Copia la cabecera y el formato de `web/guias/_plantilla.md`.
4. **Commit changes**. En un par de minutos está publicada.

**Imágenes:** súbelas a `web/guias` (Add file → Upload files), con nombres sin espacios ni tildes, y cítalas en la guía con `![Descripción](nombre.jpg)`. Con `imagen: portada.jpg` en la cabecera sale como portada. Mejor capturas propias.

### Marcar blueprints desde el juego
En **Blueprints → Marcar desde el juego**:
1. Pulsa **Elegir carpeta LIVE** y elige `C:\Program Files\Roberts Space Industries\StarCitizen\LIVE` (la que tiene `Game.log` y `logbackups`).
2. La web lee esos archivos **en tu navegador** (no se sube nada) y marca los planos que el juego anotó como "Received Blueprint" (o "Plano recibido" si juegas en español).
3. En Chrome o Edge puedes activar **Vigilar mientras juego** y dejar la pestaña abierta: los planos nuevos se marcan solos. En otros navegadores se importa a mano con la carpeta o los archivos `.log`.

Cosas a saber: solo **añade** planos; el juego borra los registros viejos, así que lo muy antiguo puede no aparecer; los nombres se comparan con los de la wiki (en inglés), y los que no se reconocen se listan; lo marcado se guarda **en ese navegador** (no se comparte entre dispositivos ni entre personas). En **Misiones** los planos que ya tienes salen con ✓.

### Forzar una actualización
**Actions → Actualizar datos y publicar → Run workflow**. La casilla *Forzar la descarga de naves* vuelve a bajar todo lo de la wiki (tarda 30-40 minutos).

### Si algo falla
- **Actions en rojo:** entra en la ejecución, abre el paso que tiene la ✖ y lee el mensaje.
- **Error "Multiple artifacts named github-pages":** no uses *Re-run*; lanza una ejecución nueva con *Run workflow*.
- **Una sección dice "datos todavía no disponibles":** puede que la descarga completa aún no haya terminado. Abre `data/meta.json` en la web y mira `ships_diag` (bloques `wiki`, `items`, `blueprints`, `missions`, `mining`): si alguno trae un `error`, dice qué falló. Los bloques que fallan se reintentan solos hasta 3 veces, cada 6 horas.
- **Los precios no se actualizan:** mira si la última ejecución de Actions salió en verde y si el flujo está activo (pestaña Actions).

## Mantenimiento

- GitHub **desactiva las ejecuciones programadas si pasan 60 días sin actividad** en el repositorio. El flujo *Mantener activo el repositorio* hace un commit mínimo el día 1 de cada mes para evitarlo. No lo borres.
- Si GitHub avisa por correo de que un flujo se desactivó, entra en Actions y pulsa **Enable workflow**.
- **Nunca subas contraseñas ni tokens** al repositorio. Si UEX te da un token, guárdalo en *Settings → Secrets and variables → Actions* con el nombre `UEX_TOKEN`.
- Para que tus amigos puedan editar guías: *Settings → Collaborators*.

## Ajustes en el código

| Dónde | Qué | Valor |
|---|---|---|
| `web/naves.html` → `USE_PHOTOS` | Fotos de naves (enlazadas desde UEX y la wiki) | `true` / `false` |
| `web/comercio.html` → `AGE_FILTER` | Filtro de antigüedad de los precios (hoy apagado) | `true` / `false` |
| `collector/collect.py` → `REFRESH_EVERY_H`, `REFRESH_WINDOW_D` | Refresco de naves tras un parche | 6 h durante 3 días |
| `.github/workflows/update-data.yml` → `cron` | Frecuencia de los precios | cada 15 min |
| `web/nav.js` | Menú de todas las páginas | lista de secciones |

## Estructura

```
collector/collect.py        Descarga y prepara los datos
.github/workflows/          Actualizar datos y publicar · Mantener activo
web/                        Las páginas (HTML) y nav.js
web/guias/                  Guías de eventos (.md) y sus imágenes
site/data/                  (se genera) JSON que leen las páginas
```

## Fuentes y condiciones

- **UEX Corp** (<https://uexcorp.space>): precios y naves. API pública; se consulta pocas veces por hora.
- **Star Citizen Wiki API** (<https://api.star-citizen.wiki>): estadísticas, componentes, blueprints, misiones y minería. Piden **dar crédito** y **no usarla con fines comerciales**.
- Esta web es **privada y sin ánimo de lucro**. Si algún día se hiciera pública, tuviera anuncios o cobrara, habría que revisar estas condiciones y apagar las fotos (`USE_PHOTOS`).
- Las fotos de naves se enlazan desde servidores de terceros; no se guardan en este repositorio.
