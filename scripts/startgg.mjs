/* ==========================================================
   Trae los torneos de start.gg y los guarda en datos/startgg.json
   Lo ejecuta GitHub Actions automáticamente (cada 30 min y en cada cambio).
   No necesitas tocar este archivo.

   Variables:
     STARTGG_TOKEN  → tu clave de start.gg (secreto de GitHub, nunca en el código)
     SITIO_URL      → dirección de la web publicada (para comparar y respaldo)
   ========================================================== */
import { readFile, writeFile, appendFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ENDPOINT = process.env.STARTGG_ENDPOINT || "https://api.start.gg/gql/alpha";
const ULTIMATE = 1386;            // id de Super Smash Bros. Ultimate en start.gg
const MAX_PAGINAS = 5;            // 5 x 20 = hasta 100 torneos
const MAX_CON_JUGADORES = 4;      // a cuántos torneos próximos se les traen jugadores

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SALIDA = path.join(RAIZ, "datos", "startgg.json");

// Datos de cada torneo (livianos: el podio se pide aparte, evento por evento).
const CAMPOS = `
  id name slug startAt endAt isOnline isRegistrationOpen registrationClosesAt numAttendees
  owner { id }
  images { url type }
  events { id name numEntrants state videogame { id } }`;

// start.gg a veces falla con ciertos filtros ("An unknown error has occurred"),
// así que se prueban varias formas de pedir "mis torneos", de la más precisa a la más simple.
const FORMAS = [
  {
    nombre: "torneos donde eres admin",
    query: `query A($page: Int!) { tournaments(query: { page: $page, perPage: 20, filter: { isCurrentUserAdmin: true } }) {
      pageInfo { totalPages } nodes { ${CAMPOS} } } }`,
    leer: (d) => d?.tournaments,
  },
  {
    nombre: "torneos que organizas (perfil, vista admin)",
    query: `query B($page: Int!) { currentUser { tournaments(query: { page: $page, perPage: 20, filter: { tournamentView: "admin" } }) {
      pageInfo { totalPages } nodes { ${CAMPOS} } } } }`,
    leer: (d) => d?.currentUser?.tournaments,
    soloDueno: true,
  },
  {
    nombre: "torneos de tu perfil",
    query: `query C($page: Int!) { currentUser { tournaments(query: { page: $page, perPage: 20 }) {
      pageInfo { totalPages } nodes { ${CAMPOS} } } } }`,
    leer: (d) => d?.currentUser?.tournaments,
    soloDueno: true,
  },
];

const Q_PODIO = `query Podio($id: ID!) {
  event(id: $id) {
    standings(query: { page: 1, perPage: 3 }) {
      nodes { placement entrant { name participants { gamerTag } } }
    }
  }
}`;

const Q_YO = `query Yo { currentUser { id } }`;

const Q_JUGADORES = `query JugadoresQSO($slug: String!) {
  tournament(slug: $slug) {
    participants(query: { page: 1, perPage: 12 }) {
      nodes { gamerTag images { url type } }
    }
  }
}`;

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function consultar(query, variables, token) {
  for (let intento = 1; intento <= 3; intento++) {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables }),
    });
    if ((res.status === 429 || res.status >= 500) && intento < 3) { await espera(5000 * intento); continue; }
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.errors) {
      const msg = json.errors?.map((e) => e.message + (e.path ? ` [${e.path.join(".")}]` : "")).join("; ")
        || json.message || `HTTP ${res.status}`;
      throw new Error(`start.gg respondió con error: ${msg}`);
    }
    return json.data;
  }
}

const iso = (seg) => (seg ? new Date(seg * 1000).toISOString() : null);
// Acepta "tournament/abc", "abc" o el link completo "https://www.start.gg/tournament/abc/details"
const slugCorto = (texto) => {
  const s = String(texto || "").trim();
  const m = /tournament\/([^\/?#\s]+)/.exec(s);
  return (m ? m[1] : s).toLowerCase();
};
function imagen(imgs, tipo) {
  const lista = imgs || [];
  return (lista.find((i) => i?.type === tipo) || (tipo === "profile" ? lista[0] : null))?.url || null;
}

// Eventos de Smash Ultimate. Si start.gg no dice el juego, se aceptan todos.
const eventosUltimate = (t) =>
  (t.events || []).filter((e) => e && (!e.videogame?.id || String(e.videogame.id) === String(ULTIMATE)));

/** ¿El torneo es de Ultimate? (o todavía no tiene eventos creados) */
export const esDeUltimate = (t) => !(t.events || []).length || eventosUltimate(t).length > 0;

/** Convierte la respuesta de start.gg al formato que usa la web. */
export function normalizar(nodos, ocultar = []) {
  const ocultos = new Set(ocultar.map(slugCorto));
  return nodos
    .filter((t) => t?.slug && t.startAt && esDeUltimate(t) && !ocultos.has(slugCorto(t.slug)))
    .map((t) => {
      const ev = eventosUltimate(t)
        .sort((a, b) => (b?.numEntrants || 0) - (a?.numEntrants || 0))[0] || null;
      const terminado = ev?.state === "COMPLETED";
      const podio = terminado
        ? (ev.standings?.nodes || ev._podio || [])
            .filter((s) => s?.placement >= 1 && s.placement <= 3)
            .sort((a, b) => a.placement - b.placement)
            .map((s) => ({
              puesto: s.placement,
              tag: s.entrant?.participants?.[0]?.gamerTag || s.entrant?.name || "",
            }))
        : [];
      return {
        slug: slugCorto(t.slug),
        nombre: t.name,
        startgg: `https://www.start.gg/${String(t.slug).replace(/^\/+/, "")}`,
        inicio: iso(t.startAt),
        fin: iso(t.endAt),
        online: Boolean(t.isOnline),
        inscripciones_abiertas: Boolean(t.isRegistrationOpen),
        cierre_inscripciones: iso(t.registrationClosesAt),
        inscritos: ev?.numEntrants ?? t.numAttendees ?? 0,
        estado: ev?.state || null,
        imagen: imagen(t.images, "profile"),
        podio,
        jugadores: [],
      };
    })
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
}

function normalizarJugadores(data) {
  return (data?.tournament?.participants?.nodes || [])
    .filter((p) => p?.gamerTag)
    .map((p) => ({ tag: p.gamerTag.trim(), avatar: imagen(p.images, "profile") }));
}

async function salidaGitHub(clave, valor) {
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `${clave}=${valor}\n`);
}

async function publicadoActual() {
  const base = process.env.SITIO_URL;
  if (!base) return null;
  try {
    const res = await fetch(new URL("datos/startgg.json", base.endsWith("/") ? base : base + "/"), { cache: "no-store" });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

/** Prueba cada forma de pedir los torneos hasta que una traiga resultados. */
async function traerTorneos(token) {
  const fallas = [];
  let yo = null;
  for (const forma of FORMAS) {
    try {
      const nodos = [];
      for (let page = 1; page <= MAX_PAGINAS; page++) {
        const conexion = forma.leer(await consultar(forma.query, { page }, token));
        nodos.push(...(conexion?.nodes || []));
        if (page >= (conexion?.pageInfo?.totalPages || 1)) break;
      }
      let lista = nodos;
      if (forma.soloDueno) {
        // Solo torneos donde la cuenta de la clave es dueña (así nunca salen torneos ajenos donde solo jugaste).
        yo ??= (await consultar(Q_YO, {}, token))?.currentUser?.id;
        lista = nodos.filter((t) => yo && String(t.owner?.id) === String(yo));
      }
      const detalle = forma.soloDueno ? `${nodos.length} en total, ${lista.length} tuyos` : `${lista.length}`;
      if (lista.length) {
        console.log(`Forma usada: ${forma.nombre} (${detalle})`);
        if (fallas.length) console.log(`  (antes: ${fallas.join(" | ")})`);
        return lista;
      }
      console.log(`  · ${forma.nombre}: 0 torneos (${detalle})`);
      fallas.push(`${forma.nombre}: 0 torneos`);
    } catch (e) {
      console.log(`  ✗ ${forma.nombre}: ${e.message}`);
      fallas.push(`${forma.nombre}: ${e.message}`);
    }
  }
  if (fallas.every((f) => f.endsWith(": 0 torneos"))) {
    console.log("::warning::start.gg no devolvió torneos tuyos. ¿La clave es de la cuenta que organiza los torneos de QSO?");
    return [];
  }
  throw new Error(`Ninguna forma funcionó → ${fallas.join(" | ")}`);
}

async function main() {
  const token = process.env.STARTGG_TOKEN;
  const anterior = await publicadoActual();

  if (!token) {
    console.log("::warning::No hay STARTGG_TOKEN configurado. La web se publica solo con datos/torneos.json.");
    if (anterior) await writeFile(SALIDA, JSON.stringify(anterior, null, 2) + "\n");
    await salidaGitHub("cambios", "false");
    return;
  }

  let ocultar = [];
  try { ocultar = JSON.parse(await readFile(path.join(RAIZ, "datos", "ajustes.json"), "utf8")).startgg_ocultar || []; }
  catch { /* sin lista de ocultos */ }

  try {
    const nodos = await traerTorneos(token);

    // Podio: se pide aparte para cada evento terminado (si uno falla, los demás siguen).
    for (const t of nodos) {
      const ev = eventosUltimate(t).sort((a, b) => (b?.numEntrants || 0) - (a?.numEntrants || 0))[0];
      if (ev?.state !== "COMPLETED") continue;
      try { ev._podio = (await consultar(Q_PODIO, { id: ev.id }, token))?.event?.standings?.nodes || []; }
      catch (e) { console.log(`::warning::No se pudo traer el podio de ${t.slug}: ${e.message}`); }
    }

    const torneos = normalizar(nodos, ocultar);

    const ahora = Date.now();
    const proximos = torneos.filter((t) => new Date(t.fin || t.inicio).getTime() > ahora).slice(0, MAX_CON_JUGADORES);
    for (const t of proximos) {
      try { t.jugadores = normalizarJugadores(await consultar(Q_JUGADORES, { slug: t.slug }, token)); }
      catch (e) { console.log(`::warning::No se pudieron traer jugadores de ${t.slug}: ${e.message}`); }
    }

    const cambios = !anterior || JSON.stringify(anterior.torneos) !== JSON.stringify(torneos);
    const archivo = {
      _nota: "Archivo generado automáticamente desde start.gg. No lo edites: se sobrescribe.",
      actualizado: cambios ? new Date().toISOString() : anterior.actualizado,
      torneos,
    };
    await writeFile(SALIDA, JSON.stringify(archivo, null, 2) + "\n");
    await salidaGitHub("cambios", String(cambios));
    console.log(`start.gg: ${torneos.length} torneo(s) · ${cambios ? "hay cambios" : "sin cambios"}`);
    for (const t of torneos) console.log(`  - ${t.inicio}  ${t.nombre}  (${t.inscritos} inscritos, ${t.estado || "sin evento"})`);
  } catch (error) {
    if (anterior) {
      console.log(`::warning::${error.message}. Se mantienen los últimos datos publicados.`);
      await writeFile(SALIDA, JSON.stringify(anterior, null, 2) + "\n");
      await salidaGitHub("cambios", "false");
      return;
    }
    console.log(`::error::${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
