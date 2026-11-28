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
const MAX_PAGINAS = 4;            // 4 x 25 = hasta 100 torneos
const MAX_CON_JUGADORES = 4;      // a cuántos torneos próximos se les traen jugadores

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SALIDA = path.join(RAIZ, "datos", "startgg.json");

const Q_TORNEOS = `query TorneosQSO($page: Int!) {
  tournaments(query: {
    page: $page
    perPage: 25
    sortBy: "startAt desc"
    filter: { isCurrentUserAdmin: true, published: true, videogameIds: [${ULTIMATE}] }
  }) {
    pageInfo { totalPages }
    nodes {
      id name slug startAt endAt isOnline isRegistrationOpen registrationClosesAt numAttendees
      url(relative: false)
      images { url type }
      events(filter: { videogameId: [${ULTIMATE}] }) {
        id name numEntrants state startAt
        standings(query: { page: 1, perPage: 3 }) {
          nodes { placement entrant { name participants { gamerTag } } }
        }
      }
    }
  }
}`;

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
      const msg = json.errors?.map((e) => e.message).join("; ") || json.message || `HTTP ${res.status}`;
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

/** Convierte la respuesta de start.gg al formato que usa la web. */
export function normalizar(nodos, ocultar = []) {
  const ocultos = new Set(ocultar.map(slugCorto));
  return nodos
    .filter((t) => t?.slug && t.startAt && !ocultos.has(slugCorto(t.slug)))
    .map((t) => {
      const ev = (t.events || [])
        .slice()
        .sort((a, b) => (b?.numEntrants || 0) - (a?.numEntrants || 0))[0] || null;
      const terminado = ev?.state === "COMPLETED";
      const podio = terminado
        ? (ev.standings?.nodes || [])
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
        startgg: t.url || `https://www.start.gg/${t.slug}`,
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
    const nodos = [];
    for (let page = 1; page <= MAX_PAGINAS; page++) {
      const data = await consultar(Q_TORNEOS, { page }, token);
      nodos.push(...(data?.tournaments?.nodes || []));
      if (page >= (data?.tournaments?.pageInfo?.totalPages || 1)) break;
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
