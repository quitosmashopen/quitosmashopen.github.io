/* ==========================================================
   Quito Smash Open — lógica del sitio
   Lee datos/torneos.json y datos/ajustes.json y arma las secciones.
   Normalmente NO necesitas editar este archivo.
   ========================================================== */
(function () {
  "use strict";

  var ZONA = "America/Guayaquil";   // hora de Quito
  var OFFSET_QUITO = 5;             // Quito = UTC-5 (no hay horario de verano)
  var DURACION_HORAS = 5;           // cuánto se considera "en curso" un torneo
  var PUNTOS = { 1: 100, 2: 70, 3: 50 };

  var ICON = {
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>',
    discord: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"/><path d="M9 11h.01M15 11h.01"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 21l1.6-4.7A9 9 0 1 1 8 19.6L3 21Z"/></svg>'
  };

  /* ---------- utilidades ---------- */
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function $all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function esPendiente(v) { return typeof v === "string" && /^\s*TODO/i.test(v); }
  function tieneValor(v) { return typeof v === "string" && v.trim() !== "" && !esPendiente(v); }
  function url(u) { return /^https?:\/\//i.test(String(u || "")) ? String(u) : ""; }
  function mayus1(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  // "2026-12-06 15:00" (hora de Quito) -> Date
  function leerFecha(texto) {
    var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(String(texto || "").trim());
    if (!m) return null;
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] + OFFSET_QUITO, +m[5]));
  }
  function fmt(fecha, opciones) {
    return new Intl.DateTimeFormat("es-EC", Object.assign({ timeZone: ZONA }, opciones)).format(fecha);
  }
  function fechaLarga(f) {
    if (!f) return "Fecha por confirmar";
    return mayus1(fmt(f, { weekday: "long", day: "numeric", month: "long" })) +
      " · " + fmt(f, { hour: "2-digit", minute: "2-digit", hour12: false });
  }

  function estado(t, ahora) {
    if (t._estadoSG === "COMPLETED") return "pasado";
    if (!t._fecha) return "proximo";
    if (ahora < t._fecha.getTime()) return "proximo";
    var fin = t._fin ? t._fin.getTime() : t._fecha.getTime() + DURACION_HORAS * 3600 * 1000;
    if (t._estadoSG === "ACTIVE" || ahora < fin) return "en-curso";
    return "pasado";
  }

  /* ---------- unir start.gg + torneos.json ---------- */
  function slugDe(link) {
    var m = /tournament\/([^\/?#]+)/.exec(String(link || ""));
    return m ? m[1].toLowerCase() : "";
  }
  function lleno(v) {
    return !(v == null || v === "" || (Array.isArray(v) && v.length === 0));
  }
  function desdeStartgg(s) {
    return {
      nombre: s.nombre,
      startgg: s.startgg,
      modalidad: s.online ? "Online" : "Presencial",
      inscritos: s.inscritos,
      inscripciones_abiertas: s.inscripciones_abiertas,
      jugadores: s.jugadores || [],
      podio: s.podio || [],
      _fecha: s.inicio ? new Date(s.inicio) : null,
      _fin: s.fin ? new Date(s.fin) : null,
      _cierre: s.cierre_inscripciones ? new Date(s.cierre_inscripciones) : null,
      _estadoSG: s.estado || null,
      _auto: true
    };
  }
  // Lo que viene de start.gg manda en fecha, inscritos y tags del podio.
  // Lo que escribes en torneos.json agrega/corrige: nombre, tipo, inscripción, cupos, premio, personajes.
  function unir(auto, manuales) {
    var porSlug = {};
    var resultado = (auto || []).map(function (s) {
      var t = desdeStartgg(s);
      porSlug[String(s.slug || "").toLowerCase()] = t;
      return t;
    });
    (manuales || []).forEach(function (m) {
      var base = porSlug[slugDe(m.startgg)];
      if (!base) {
        var c = Object.assign({}, m);
        c._fecha = leerFecha(m.fecha);
        if (!c._fecha) console.warn("Fecha con formato incorrecto en el torneo:", m.nombre, m.fecha);
        resultado.push(c);
        return;
      }
      ["nombre", "tipo", "inscripcion", "cupos", "modalidad", "formato", "premio", "destacado"].forEach(function (k) {
        if (lleno(m[k])) base[k] = m[k];
      });
      if (!base._fecha && m.fecha) base._fecha = leerFecha(m.fecha);
      if (lleno(m.podio)) {
        var auto = {};
        (base.podio || []).forEach(function (p) { auto[p.puesto] = p; });
        base.podio = m.podio.map(function (p) {
          return { puesto: p.puesto, tag: p.tag || (auto[p.puesto] && auto[p.puesto].tag) || "", personaje: p.personaje || "" };
        });
        (Object.keys(auto)).forEach(function (k) {
          if (!base.podio.some(function (p) { return String(p.puesto) === k; })) base.podio.push(auto[k]);
        });
      }
    });
    return resultado;
  }

  var TIPOS = {
    gratis: { clase: "tag-gratis", texto: "Gratis" },
    pago: { clase: "tag-pago", texto: "Con inscripción" },
    especial: { clase: "tag-especial", texto: "Especial" }
  };
  function tagTipo(t) {
    var tipo = TIPOS[String(t.tipo || "").toLowerCase()];
    return tipo ? '<span class="tag ' + tipo.clase + '">' + tipo.texto + "</span>" : "";
  }
  function tagsEstado(t) {
    var h = "";
    if (t._estado === "en-curso") h += '<span class="tag tag-live">En curso</span>';
    if (t._estado === "proximo" && t.inscripciones_abiertas === false) h += '<span class="tag">Inscripciones cerradas</span>';
    return h + tagTipo(t);
  }
  function textoInscritos(t) {
    if (t.inscritos == null) return "";
    return "<b>" + esc(t.inscritos) + (t.cupos ? " / " + esc(t.cupos) : "") + "</b> inscritos";
  }
  function iniciales(tag) { return String(tag || "?").trim().slice(0, 2).toUpperCase(); }
  function tiraJugadores(t) {
    var js = t.jugadores || [];
    if (!js.length) return "";
    var resto = Math.max(0, (Number(t.inscritos) || 0) - js.length);
    return '<div class="players"><span class="players-title">Ya inscritos</span><ul>' + js.map(function (j) {
      // Si la foto no carga, quedan visibles las iniciales que están debajo.
      return '<li><span class="avatar">' + esc(iniciales(j.tag)) + (url(j.avatar)
        ? '<img src="' + esc(j.avatar) + '" alt="" loading="lazy" referrerpolicy="no-referrer" width="28" height="28" onerror="this.remove()">'
        : "") + "</span><b>" + esc(j.tag) + "</b></li>";
    }).join("") + (resto ? '<li class="more"><span class="avatar">+' + resto + "</span><b>más</b></li>" : "") + "</ul></div>";
  }
  function esPagado(t) {
    var tipo = String(t.tipo || "").toLowerCase();
    return tipo === "pago" || (tipo === "especial" && t.inscripcion && !/gratis/i.test(t.inscripcion));
  }
  function metaLista(t) {
    var items = [];
    if (t.modalidad) items.push(esc(t.modalidad));
    if (t._estado !== "pasado" && t.inscritos != null) items.push(textoInscritos(t));
    else if (t.cupos) items.push("<b>" + esc(t.cupos) + "</b> cupos");
    if (t.inscripcion) items.push("Inscripción: <b>" + esc(t.inscripcion) + "</b>");
    if (t.premio) items.push("Premio: <b>" + esc(t.premio) + "</b>");
    if (t.formato) items.push(esc(t.formato));
    return '<ul class="meta-list">' + items.map(function (i) { return "<li>" + i + "</li>"; }).join("") + "</ul>";
  }
  function linkWhatsApp(t) {
    var texto = t.nombre + " — " + fechaLarga(t._fecha) + " (hora de Quito). " +
      (url(t.startgg) ? "Inscríbete: " + t.startgg : "");
    return "https://wa.me/?text=" + encodeURIComponent(texto);
  }

  /* ---------- carga de datos ---------- */
  function cargar(ruta) {
    return fetch(ruta, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("No se encontró " + ruta);
      return r.text();
    }).then(function (txt) {
      try { return JSON.parse(txt); }
      catch (e) { throw new Error("Hay un error de formato en " + ruta + " (revisa comas y comillas). Detalle: " + e.message); }
    });
  }
  function mostrarError(msg) {
    console.error(msg);
    var div = document.createElement("div");
    div.className = "data-error";
    div.setAttribute("role", "alert");
    div.textContent = msg;
    document.body.insertBefore(div, document.body.firstChild);
  }

  /* ---------- secciones ---------- */
  function renderDestacado(el, proximos, ajustes) {
    var t = proximos.filter(function (x) { return x.destacado; })[0] || proximos[0];
    if (!t) {
      el.innerHTML =
        '<div class="featured featured-empty">' +
        '<div class="featured-label"><span class="kicker">Próximo torneo</span></div>' +
        "<h3>Estamos armando el próximo bracket</h3>" +
        "<p>Anunciamos cada torneo primero en Instagram" + (tieneValor(ajustes.discord) ? " y Discord" : "") + ". Síguenos para no perderte la inscripción.</p>" +
        '<div class="featured-actions">' +
        (url(ajustes.instagram) ? '<a class="btn btn-primary btn-block" href="' + esc(ajustes.instagram) + '" target="_blank" rel="noopener">Seguir en Instagram ' + ICON.arrow + "</a>" : "") +
        (tieneValor(ajustes.discord) ? '<a class="text-link" href="' + esc(ajustes.discord) + '" target="_blank" rel="noopener">Entrar al Discord ' + ICON.arrow + "</a>" : "") +
        "</div></div>";
      return;
    }
    var enCurso = t._estado === "en-curso";
    var cerradas = !enCurso && t.inscripciones_abiertas === false;
    var cierre = !enCurso && !cerradas && t._cierre && t._cierre.getTime() > Date.now()
      ? '<p class="deadline">Inscripciones hasta: <b>' + esc(fechaLarga(t._cierre)) + "</b></p>" : "";
    var html =
      '<article class="featured" aria-labelledby="destacado-nombre">' +
      '<div class="featured-label"><span class="kicker">' + (enCurso ? "Jugándose ahora" : "Próximo torneo") + "</span>" +
      tagsEstado(t) + "</div>" +
      '<h3 id="destacado-nombre">' + esc(t.nombre) + "</h3>" +
      '<p class="when">' + esc(fechaLarga(t._fecha)) + "<small>Hora de Quito (Ecuador)</small></p>" +
      metaLista(t) + cierre +
      (!enCurso && t._fecha ? '<div class="countdown" data-countdown="' + t._fecha.getTime() + '" aria-label="Cuenta regresiva">' +
        "<div><strong>00</strong><small>Días</small></div><div><strong>00</strong><small>Horas</small></div>" +
        "<div><strong>00</strong><small>Min</small></div><div><strong>00</strong><small>Seg</small></div></div>" : "") +
      '<div class="featured-actions">' +
      (url(t.startgg) ? '<a class="btn btn-primary btn-block" href="' + esc(t.startgg) + '" target="_blank" rel="noopener">' +
        (enCurso ? "Ver bracket en start.gg " : cerradas ? "Ver torneo en start.gg " : "Inscribirme en start.gg ") + ICON.arrow + "</a>" : "") +
      '<div class="row">' +
      (esPagado(t) && !enCurso && !cerradas ? '<a class="text-link" href="pagos.html">Cómo pagar la inscripción ' + ICON.arrow + "</a>" : "") +
      '<a class="text-link" href="' + linkWhatsApp(t) + '" target="_blank" rel="noopener">Compartir por WhatsApp ' + ICON.whatsapp + "</a>" +
      "</div></div>" + tiraJugadores(t) + "</article>";
    el.innerHTML = html;
    iniciarCuentaRegresiva();
  }

  function tarjetaTorneo(t) {
    var dia = t._fecha ? fmt(t._fecha, { day: "numeric" }) : "--";
    var mes = t._fecha ? fmt(t._fecha, { month: "short" }).replace(".", "") : "Por def.";
    var podio = (t.podio || []).slice().sort(function (a, b) { return a.puesto - b.puesto; });
    var abierto = t._estado === "proximo" && t.inscripciones_abiertas !== false;
    return '<article class="t-card">' +
      '<div class="t-date"><b>' + esc(dia) + "</b><span>" + esc(mes) + "</span></div>" +
      '<div class="t-body">' +
      '<div class="hero-tags">' + tagsEstado(t) + "</div>" +
      "<h3>" + esc(t.nombre) + "</h3>" +
      '<p class="when">' + esc(fechaLarga(t._fecha)) + " · hora de Quito</p>" +
      metaLista(t) +
      (podio.length ? '<ol class="podium" aria-label="Podio">' + podio.map(function (p) {
        return '<li class="p' + esc(p.puesto) + '"><b>' + esc(p.puesto) + "</b><strong>" + esc(p.tag) + "</strong><span>" + esc(p.personaje || "") + "</span></li>";
      }).join("") + "</ol>" : "") +
      '<div class="t-actions">' +
      (abierto && url(t.startgg) ? '<a class="btn btn-primary" href="' + esc(t.startgg) + '" target="_blank" rel="noopener">Inscribirme ' + ICON.arrow + "</a>" : "") +
      (!abierto && url(t.startgg) ? '<a class="text-link" href="' + esc(t.startgg) + '" target="_blank" rel="noopener">' + (t._estado === "pasado" ? "Ver resultados en start.gg " : t._estado === "en-curso" ? "Ver bracket " : "Ver en start.gg ") + ICON.arrow + "</a>" : "") +
      (abierto && esPagado(t) ? '<a class="text-link" href="pagos.html">Cómo pagar ' + ICON.arrow + "</a>" : "") +
      "</div></div></article>";
  }

  function renderLista(el, lista, vacio) {
    el.innerHTML = lista.length
      ? '<div class="t-list">' + lista.map(tarjetaTorneo).join("") + "</div>"
      : '<div class="empty-box"><p>' + vacio + "</p></div>";
  }

  function calcularRanking(torneos) {
    var mapa = {};
    torneos.forEach(function (t) {
      (t.podio || []).forEach(function (p) {
        var tag = String(p.tag || "").trim();
        if (!tag || !PUNTOS[p.puesto]) return;
        var key = tag.toLowerCase();
        var r = mapa[key] || (mapa[key] = { tag: tag, puntos: 0, podios: 0, titulos: 0 });
        r.puntos += PUNTOS[p.puesto];
        r.podios += 1;
        if (p.puesto === 1) r.titulos += 1;
      });
    });
    var lista = Object.keys(mapa).map(function (k) { return mapa[k]; });
    lista.sort(function (a, b) {
      return b.puntos - a.puntos || b.titulos - a.titulos || b.podios - a.podios || a.tag.localeCompare(b.tag, "es");
    });
    lista.forEach(function (r, i) {
      var prev = lista[i - 1];
      r.pos = prev && prev.puntos === r.puntos && prev.titulos === r.titulos && prev.podios === r.podios ? prev.pos : i + 1;
    });
    return lista;
  }

  function renderRanking(el, torneos) {
    var limite = parseInt(el.getAttribute("data-limit"), 10) || 999;
    var lista = calcularRanking(torneos).slice(0, limite);
    if (!lista.length) { el.innerHTML = '<div class="empty-box"><p>El ranking aparece cuando se juegue el primer torneo.</p></div>'; return; }
    el.innerHTML = '<table class="ranking"><thead><tr><th scope="col">#</th><th scope="col">Jugador</th>' +
      '<th scope="col" class="num hide-sm">Podios</th><th scope="col" class="num hide-sm">Títulos</th><th scope="col" class="pts">Pts</th></tr></thead><tbody>' +
      lista.map(function (r) {
        return '<tr><td class="pos">' + String(r.pos).padStart(2, "0") + '</td><td class="tagname">' + esc(r.tag) +
          '</td><td class="num hide-sm">' + r.podios + '</td><td class="num hide-sm">' + r.titulos +
          '</td><td class="pts">' + r.puntos + "</td></tr>";
      }).join("") + "</tbody></table>";
  }

  function renderHito(el, ajustes) {
    var h = ajustes.hito || {};
    if (!h.activo) { el.hidden = true; return; }
    var meta = Number(h.meta_seguidores) || 1000;
    var actuales = Number(h.seguidores_actuales);
    $all("[data-hito='meta']").forEach(function (n) { n.textContent = meta.toLocaleString("es-EC"); });
    $all("[data-hito='premio']").forEach(function (n) { n.textContent = h.premio || ""; });
    $all("[data-hito='cupos']").forEach(function (n) { n.textContent = h.cupos || ""; });
    var prog = el.querySelector("[data-hito='progreso']");
    if (prog) {
      if (h.seguidores_actuales != null && actuales >= 0) {
        var pct = Math.max(0, Math.min(100, Math.round((actuales / meta) * 100)));
        prog.innerHTML = '<div class="progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + meta + '" aria-valuenow="' + actuales + '"><i style="width:' + pct + '%"></i></div>' +
          "<small>" + actuales.toLocaleString("es-EC") + " / " + meta.toLocaleString("es-EC") + " seguidores</small>";
      } else {
        prog.remove();
      }
    }
  }

  function renderBanco(el, ajustes) {
    var p = ajustes.pagos || {};
    var filas = [
      ["Banco", p.banco], ["Tipo de cuenta", p.tipo_cuenta], ["Número de cuenta", p.numero_cuenta, true],
      ["Titular", p.titular], ["Cédula / RUC", p.cedula_ruc, true], ["Correo", p.correo, true]
    ];
    el.innerHTML = '<dl class="bank">' + filas.filter(function (f) { return f[1] != null && f[1] !== ""; }).map(function (f) {
      var pendiente = esPendiente(f[1]);
      return '<div class="bank-row"><dt>' + f[0] + "</dt>" +
        (pendiente ? '<dd class="pending">' + esc(String(f[1]).replace(/^\s*TODO:?\s*/i, "")) + "</dd>" : "<dd>" + esc(f[1]) + "</dd>") +
        (f[2] && !pendiente ? '<button type="button" class="copy-btn" data-copy="' + esc(f[1]) + '">Copiar</button>' : "") +
        "</div>";
    }).join("") +
      (tieneValor(p.qr_imagen) ? '<div class="bank-qr"><img src="' + esc(p.qr_imagen) + '" alt="Código QR para transferir" loading="lazy" width="220" height="220"></div>' : "") +
      "</dl>";
  }

  function urlIncrustada(link) {
    var u = url(link);
    if (!u) return "";
    var tally = /tally\.so\/r\/([A-Za-z0-9]+)/.exec(u);
    if (tally) return "https://tally.so/embed/" + tally[1] + "?alignLeft=1&hideTitle=1&transparentBackground=0&dynamicHeight=1";
    if (/docs\.google\.com\/forms/.test(u)) return u.split("?")[0].replace(/\/edit$/, "/viewform") + "?embedded=true";
    return u;
  }

  function renderFormulario(el, ajustes) {
    var link = url(ajustes.formulario_comprobantes);
    if (!link) {
      el.innerHTML = '<div class="empty-box"><p><b>El formulario estará disponible pronto.</b> Mientras tanto, escríbenos por Instagram ' +
        esc(ajustes.instagram_usuario || "") + " con tu tag de start.gg y la foto del comprobante.</p>" +
        (url(ajustes.instagram) ? '<a class="btn btn-instagram" href="' + esc(ajustes.instagram) + '" target="_blank" rel="noopener">' + ICON.instagram + " Escribir por Instagram</a>" : "") + "</div>";
      return;
    }
    el.innerHTML = '<iframe class="form-frame" src="' + esc(urlIncrustada(link)) + '" title="Formulario para subir el comprobante de pago" loading="lazy"></iframe>' +
      '<p class="note">¿No se ve bien el formulario? <a class="text-link" href="' + esc(link) + '" target="_blank" rel="noopener">Ábrelo en otra pestaña ' + ICON.arrow + "</a></p>";
  }

  function aplicarLinks(ajustes) {
    $all("[data-link]").forEach(function (a) {
      var v = ajustes[a.getAttribute("data-link")];
      var li = a.parentNode && a.parentNode.tagName === "LI" ? a.parentNode : null;
      if (url(v)) { a.href = v; a.hidden = false; if (li) li.hidden = false; }
      else { a.hidden = true; if (li) li.hidden = true; }
    });
    $all("[data-text]").forEach(function (n) {
      var v = ajustes[n.getAttribute("data-text")];
      if (tieneValor(v)) n.textContent = v;
    });
  }

  /* ---------- cuenta regresiva ---------- */
  var timer = null;
  function iniciarCuentaRegresiva() {
    var el = document.querySelector("[data-countdown]");
    if (!el) return;
    var objetivo = Number(el.getAttribute("data-countdown"));
    var celdas = el.querySelectorAll("strong");
    function tick() {
      var resta = Math.max(0, objetivo - Date.now());
      var s = Math.floor(resta / 1000);
      var valores = [Math.floor(s / 86400), Math.floor(s % 86400 / 3600), Math.floor(s % 3600 / 60), s % 60];
      valores.forEach(function (v, i) { celdas[i].textContent = String(v).padStart(2, "0"); });
      if (resta === 0) { clearInterval(timer); setTimeout(iniciar, 1500); }
    }
    clearInterval(timer);
    tick();
    timer = setInterval(tick, 1000);
  }

  /* ---------- menú del celular ---------- */
  function menu() {
    var btn = document.querySelector(".nav-toggle");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var abierto = document.body.classList.toggle("nav-open");
      btn.setAttribute("aria-expanded", abierto ? "true" : "false");
      btn.setAttribute("aria-label", abierto ? "Cerrar menú" : "Abrir menú");
    });
    $all(".main-nav a").forEach(function (a) {
      a.addEventListener("click", function () {
        document.body.classList.remove("nav-open");
        btn.setAttribute("aria-expanded", "false");
      });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && document.body.classList.contains("nav-open")) btn.click();
    });
  }

  /* ---------- botón copiar ---------- */
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-copy]");
    if (!b) return;
    var texto = b.getAttribute("data-copy");
    var listo = function () { b.textContent = "Copiado"; setTimeout(function () { b.textContent = "Copiar"; }, 1800); };
    if (navigator.clipboard) navigator.clipboard.writeText(texto).then(listo, function () {});
  });

  /* ---------- arranque ---------- */
  function iniciar() {
    $all("[data-year]").forEach(function (n) { n.textContent = new Date().getFullYear(); });
    Promise.all([
      cargar("datos/torneos.json"),
      cargar("datos/ajustes.json"),
      // Generado automáticamente desde start.gg (puede no existir todavía)
      fetch("datos/startgg.json", { cache: "no-cache" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; })
    ]).then(function (res) {
      var torneos = unir(res[2] && res[2].torneos, res[0].torneos);
      var ajustes = res[1] || {};
      var ahora = Date.now();
      torneos.forEach(function (t) { t._estado = estado(t, ahora); });

      var proximos = torneos.filter(function (t) { return t._estado !== "pasado"; })
        .sort(function (a, b) { return (a._fecha || Infinity) - (b._fecha || Infinity); });
      var pasados = torneos.filter(function (t) { return t._estado === "pasado"; })
        .sort(function (a, b) { return b._fecha - a._fecha; });

      aplicarLinks(ajustes);
      $all("[data-render='destacado']").forEach(function (el) { renderDestacado(el, proximos, ajustes); });
      $all("[data-render='proximos']").forEach(function (el) {
        renderLista(el, proximos, "Todavía no hay torneos anunciados. Síguenos en Instagram para enterarte primero.");
      });
      $all("[data-render='pasados']").forEach(function (el) {
        renderLista(el, pasados, "Aún no hay torneos terminados.");
      });
      $all("[data-render='ranking']").forEach(function (el) { renderRanking(el, torneos); });
      $all("[data-render='hito']").forEach(function (el) { renderHito(el, ajustes); });
      $all("[data-render='banco']").forEach(function (el) { renderBanco(el, ajustes); });
      $all("[data-render='formulario']").forEach(function (el) { renderFormulario(el, ajustes); });
    }).catch(function (err) {
      mostrarError(err.message);
    });
  }

  menu();
  iniciar();
})();
