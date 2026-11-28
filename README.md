# Web de Quito Smash Open

Sitio estático (HTML + CSS + JavaScript). No hay nada que instalar ni "compilar":
lo que ves en esta carpeta es exactamente lo que se publica.

## Mapa de archivos

| Archivo | Para qué sirve | ¿Lo vas a tocar? |
|---|---|---|
| `datos/torneos.json` | Datos extra de torneos (tipo, valor, premio, personajes) | **Sí, a veces** |
| `datos/ajustes.json` | Links de Discord/Instagram, formulario, datos bancarios, hito, torneos a ocultar | **Sí, a veces** |
| `datos/startgg.json` | Lo crea GitHub solo con los datos de start.gg (no está en tu Mac) | No |
| `scripts/startgg.mjs` | Programa que consulta start.gg | No |
| `.github/workflows/publicar.yml` | Le dice a GitHub que publique y revise start.gg cada 30 min | No |
| `index.html` | Inicio | Para cambiar textos |
| `torneos.html` | Torneos y ranking | Casi nunca |
| `reglas.html` | Reglamento | Una vez, para pegar el ruleset |
| `pagos.html` | Pasos de pago y formulario | Para cambiar textos |
| `css/estilos.css` | Colores y diseño | Rara vez |
| `js/app.js` | Lógica (cuenta regresiva, ranking, etc.) | No |
| `img/` | Logo, favicon, ilustración, imagen para compartir | Para cambiar imágenes |

---

## Agregar un torneo

**Lo normal: créalo en start.gg y nada más.** Cuando lo publicas en start.gg, en máximo 30 minutos aparece en la web: fecha, cuenta regresiva, inscritos, si la inscripción está abierta, los primeros jugadores y, al terminar, el podio y los puntos del ranking.

(Esto funciona cuando la clave de start.gg está guardada en GitHub: ver `PUBLICAR.md`, pasos 5 y 6).

### Agregar lo que start.gg no sabe

start.gg no le dice a la web si el torneo es gratis o pagado, cuánto cuesta, el premio ni los personajes del podio. Para agregarlo, en `datos/torneos.json`, dentro de `"torneos": [ ... ]`, después del último `}`, pon una **coma** y pega esto con el **mismo link de start.gg**:

```json
    {
      "startgg": "https://www.start.gg/tournament/qso-semanal-1",
      "tipo": "pago",
      "inscripcion": "US$2",
      "cupos": 32,
      "premio": "Escribe aquí el premio"
    }
```

Con `cupos`, la web muestra "14 / 32 inscritos". Lo que escribas aquí gana sobre start.gg en: `nombre`, `tipo`, `inscripcion`, `cupos`, `premio`, `formato` y `destacado`. La fecha, los inscritos y los tags del podio siempre salen de start.gg.

**Personajes del podio:** agrega `"podio"` al mismo bloque. Basta con el puesto y el personaje; el tag lo pone start.gg:

```json
      "podio": [
        { "puesto": 1, "personaje": "Byleth" },
        { "puesto": 2, "personaje": "Samus" },
        { "puesto": 3, "personaje": "Rey Dedede" }
      ]
```

**Ocultar un torneo de start.gg** (por ejemplo, uno de prueba): en `datos/ajustes.json` → `"startgg_ocultar": ["https://www.start.gg/tournament/nombre"]`.

### Torneo que NO está en start.gg

Si alguna vez haces un torneo fuera de start.gg, escríbelo completo en `torneos.json`. Dentro de `"torneos": [ ... ]`, después del último `}`, pon una **coma** y pega esto:

```json
    {
      "nombre": "QSO Semanal #1",
      "fecha": "2026-12-06 15:00",
      "tipo": "gratis",
      "inscripcion": "Gratis",
      "cupos": 32,
      "modalidad": "Online",
      "formato": "Doble eliminación",
      "premio": "",
      "startgg": "https://www.start.gg/tournament/NOMBRE-DEL-TORNEO",
      "destacado": false,
      "podio": []
    }
```

3. Cambia los valores:

| Campo | Qué poner |
|---|---|
| `nombre` | Nombre del torneo |
| `fecha` | `AAAA-MM-DD HH:MM` en **hora de Quito**. Ej.: `2026-12-06 15:00` |
| `tipo` | `gratis`, `pago` o `especial` (cambia el color de la etiqueta) |
| `inscripcion` | Texto libre: `Gratis`, `US$2`, etc. |
| `cupos` | Número, sin comillas |
| `startgg` | Link del torneo en start.gg |
| `premio`, `formato` | Opcionales; deja `""` si no aplica |
| `destacado` | `true` para forzarlo en la portada. Si es `false`, sale el más cercano |
| `podio` | Déjalo vacío `[]` hasta que termine el torneo |

**La web hace sola:** ordenar próximos y pasados por fecha, mostrar el más cercano en la portada con cuenta regresiva y marcarlo "En curso" mientras se juega.

### Podio de un torneo que NO está en start.gg

```json
      "podio": [
        { "puesto": 1, "tag": "Clancy", "personaje": "Byleth" },
        { "puesto": 2, "tag": "PercivalKnight", "personaje": "Samus" },
        { "puesto": 3, "tag": "Definitix", "personaje": "Rey Dedede" }
      ]
```

El ranking se recalcula solo: 100 / 70 / 50 puntos. Escribe cada tag **siempre igual** para que se sumen bien.

### Si algo sale mal
Si te olvidas una coma o una comilla, la web muestra arriba una **franja rosa** con el archivo y la línea del error. Corrígelo y listo.
Para revisar un JSON antes de guardarlo: pégalo en https://jsonlint.com

---

## Cambiar links, datos bancarios y el hito

Todo está en `datos/ajustes.json`:

- `"discord"`: el link de invitación. Si está vacío (`""`), los botones de Discord se ocultan.
- `"formulario_comprobantes"`: el link de tu formulario de Tally (`https://tally.so/r/...`) o de Google Forms.
- `"pagos"`: reemplaza cada `"TODO: ..."` por el dato real. Mientras diga TODO, la web muestra "Pendiente".
  - `"qr_imagen"`: opcional. Sube la imagen del QR a `img/` y pon `"img/qr.png"`.
- `"hito"`: `"activo": false` oculta la sección de los 1000 seguidores. En `"seguidores_actuales"` pon tu número actual (ej. `640`) y aparece una barra de progreso. Con `null` no se muestra.

## Cambiar textos

Abre el `.html` de la página, busca la frase con Cmd + F y cámbiala. No borres lo que está entre `< >`.

## Pegar el reglamento

En `reglas.html` hay un comentario grande que dice **TODO: PEGA AQUÍ TU REGLAMENTO FINAL**, con el formato a seguir. Pega tus reglas ahí y borra el recuadro "Reglamento en preparación".

## Cambiar colores

Al principio de `css/estilos.css` están los colores de la marca (`--solar` amarillo, `--cyan` celeste, `--magenta` rosa, `--ink` azul noche).

## Republicar

Si editas en GitHub, se republica sola en 1 o 2 minutos. Los datos de start.gg se revisan cada 30 minutos. Para forzarlo: **Actions → Publicar web → Run workflow**.
Si editas en tu Mac: en GitHub → **Add file → Upload files** → arrastra los archivos cambiados (se reemplazan) → **Commit changes**.
Guía completa: `PUBLICAR.md` (en la carpeta del proyecto).

---

## Crear el formulario de comprobantes (Tally, gratis)

1. Entra a https://tally.so y crea una cuenta.
2. **Create form** → ponle de título "Comprobante de inscripción — QSO".
3. Agrega estas preguntas (escribe `/` para elegir el tipo):
   - **Tag de start.gg**: Short answer, obligatoria.
   - **Torneo**: Short answer o Dropdown, obligatoria.
   - **Nombre de quien hizo la transferencia**: Short answer, obligatoria.
   - **Comprobante**: File upload, obligatoria.
   - **WhatsApp o usuario de Discord**: Short answer, opcional.
4. **Publish** → copia el link (`https://tally.so/r/xxxxx`) → pégalo en `ajustes.json` → `"formulario_comprobantes"`.
5. En el formulario → **Integrations** o **Settings**, activa el aviso por correo cuando llega una respuesta.
6. Las respuestas y los archivos quedan en Tally → **Submissions**.

> Los comprobantes tienen datos personales. Revísalos y bórralos cuando ya no los necesites.

**Alternativa: Google Forms.** Funciona igual: pega su link en el mismo campo. La diferencia es que para subir archivos el jugador tiene que iniciar sesión con Google.
