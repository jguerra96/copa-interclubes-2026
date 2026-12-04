// Copa Interclubes 2026 · página de árbitros
// Entrada con PIN, lista de cruces y carga de resultados partido a partido.
// Cada cambio se guarda primero en el celular y se envía a la planilla;
// si no hay señal, se reintenta solo.

const $ = (id) => document.getElementById(id);
const api = Torneo.api;

const CLAVES = {
  pin: "copa2026-arb-pin",
  nombre: "copa2026-arb-nombre",
  rol: "copa2026-arb-rol", // "arbitro" carga resultados; "director" carga jugadores
  pendientes: "copa2026-arb-pendientes",
};

let datos = null;
let vivo = { series: {}, partidos: {} };
let cruceAbierto = "";
let ultimaSync = 0;
let sinSenal = false;
let enviando = false;

// ---------- Almacenamiento local (puede fallar en modo privado) ----------

function leer(clave, defecto) {
  try {
    const v = localStorage.getItem(clave);
    return v === null ? defecto : JSON.parse(v);
  } catch (e) {
    return defecto;
  }
}

function guardar(clave, valor) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch (e) {
    /* sin almacenamiento: igual funciona mientras la página esté abierta */
  }
}

let pendientes = leer(CLAVES.pendientes, []);

const esDirector = () => leer(CLAVES.rol, "arbitro") === "director";

// ---------- Utilidades ----------

function escapar(texto) {
  const div = document.createElement("div");
  div.textContent = texto ?? "";
  return div.innerHTML;
}

function corto(club) {
  if (!club) return "Por definir";
  if (club === "Stade Français") return "Stade";
  return club.replace(/^(Club de Golf|Club de Tenis|Club|Estadio|Stadio)\s+/, "");
}

function aviso(texto, tipo = "") {
  const t = $("toast");
  t.textContent = texto;
  t.className = `toast on ${tipo}`;
  clearTimeout(aviso.timer);
  aviso.timer = setTimeout(() => (t.className = "toast"), 2600);
}

function vibrar() {
  if (navigator.vibrate) navigator.vibrate(12);
}

const DIA = (fecha) =>
  fecha.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Santiago" });
const HORA = (fecha) =>
  fecha.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Santiago" });

// Marcador guardado como "6-4 3-6 10-8" (equipo A primero), "W.O." o con " ret."
function leerMarcador(texto) {
  const t = String(texto || "");
  const sets = [...t.matchAll(/(\d+)-(\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  return { sets, wo: /w\.?o/i.test(t), ret: /ret/i.test(t) };
}

function escribirMarcador(sets, wo, ret) {
  if (wo) return "W.O.";
  const partes = sets.filter((s) => s[0] !== null && s[1] !== null).map((s) => `${s[0]}-${s[1]}`);
  return partes.join(" ") + (ret && partes.length ? " ret." : "");
}

// ---------- Estado: servidor + cambios aún no enviados ----------

// Un resultado no toca los jugadores, y los jugadores no tocan el resultado
function aplicar(estado, d) {
  if (d.accion === "partido" || d.accion === "jugadores") {
    estado.partidos[d.cruce] = { ...(estado.partidos[d.cruce] || {}) };
    const antes = estado.partidos[d.cruce][d.partido] || { estado: "por jugar" };
    estado.partidos[d.cruce][d.partido] = d.accion === "partido"
      ? { ...antes, estado: d.estado, ganador: d.ganador || "", marcador: d.marcador || "", pendiente: true }
      : { ...antes, jugadoresA: d.jugadoresA || "", jugadoresB: d.jugadoresB || "", inicio: d.inicio || "", pendiente: true };
  } else if (d.accion === "serie") {
    estado.series[d.cruce] = { estado: d.estado, ganador: d.ganador || "", acuerdo: !!d.acuerdo, pendiente: true };
  }
}

function estadoActual() {
  const e = { series: { ...(vivo.series || {}) }, partidos: { ...(vivo.partidos || {}) } };
  pendientes.forEach((p) => aplicar(e, p.cuerpo));
  return e;
}

function cruces() {
  return Torneo.todosLosCruces(datos, estadoActual());
}

function buscarCruce(id) {
  return cruces().find((c) => c.id === id);
}

// ---------- Envío con reintentos ----------

function encolar(cuerpo) {
  const clave = cuerpo.accion === "serie" ? `${cuerpo.cruce}|serie` : `${cuerpo.cruce}|${cuerpo.partido}|${cuerpo.accion}`;
  pendientes = pendientes.filter((p) => p.clave !== clave);
  pendientes.push({ clave, cuerpo: { ...cuerpo, pin: leer(CLAVES.pin, ""), por: leer(CLAVES.nombre, "") } });
  guardar(CLAVES.pendientes, pendientes);
  vibrar();
  pintar();
  enviar();
}

async function enviar() {
  if (enviando || !pendientes.length) return;
  enviando = true;
  try {
    while (pendientes.length) {
      const p = pendientes[0];
      const r = await api.enviar(p.cuerpo);
      if (!r.ok) {
        if (/pin/i.test(r.error || "")) {
          salir("El PIN cambió. Ingrésalo de nuevo.");
          return;
        }
        aviso(r.error || "No se pudo guardar", "mal");
        pendientes.shift();
      } else {
        pendientes.shift();
        if (r.series) vivo = r;
        else if (r.estado) vivo = r.estado;
        ultimaSync = Date.now();
        aviso("Guardado ✓", "bien");
      }
      guardar(CLAVES.pendientes, pendientes);
      sinSenal = false;
    }
  } catch (e) {
    sinSenal = true;
    aviso("Sin señal · se enviará solo", "mal");
    setTimeout(enviar, 6000);
  } finally {
    enviando = false;
    pintar();
  }
}

async function actualizar() {
  if (!leer(CLAVES.pin, "") || document.hidden) return;
  try {
    const r = await api.estado(leer(CLAVES.pin, ""));
    if (r && r.ok === false && /pin/i.test(r.error || "")) {
      salir("El PIN cambió. Ingrésalo de nuevo.");
      return;
    }
    if (r && r.ok !== false) {
      vivo = r;
      ultimaSync = Date.now();
      sinSenal = false;
    }
  } catch (e) {
    sinSenal = true;
  }
  pintar();
  if (pendientes.length) enviar();
}

function pintarSync() {
  let html;
  if (pendientes.length) html = `<i class="amar"></i>${sinSenal ? "Sin señal" : "Enviando"} · ${pendientes.length}`;
  else if (sinSenal) html = '<i class="rojo"></i>Sin señal';
  else if (ultimaSync) html = '<i class="verde"></i>Al día';
  else html = '<i class="amar"></i>Conectando';
  $("sync").innerHTML = html;
  $("sync2").innerHTML = html;
}

// ---------- Vistas ----------

function mostrarVista(id) {
  for (const v of ["vLogin", "vLista", "vCruce"]) $(v).hidden = v !== id;
  window.scrollTo(0, 0);
}

function pintar() {
  if (!datos) return;
  pintarSync();
  if (!$("vLista").hidden) pintarLista();
  if (!$("vCruce").hidden) pintarCruce();
}

function chipEstado(c) {
  if (c.envivo) return '<span class="chipe vivo"><i></i>En vivo</span>';
  if (c.terminada) return '<span class="chipe fin">Terminada</span>';
  return '<span class="chipe">Por jugar</span>';
}

function pintarLista() {
  const nombre = leer(CLAVES.nombre, "");
  $("hola").textContent = nombre ? `Hola, ${nombre.split(" ")[0]}` : "Cruces";
  $("rolBarra").textContent = esDirector() ? "Director" : "Árbitros";

  const lista = cruces()
    .filter((c) => c.inicio)
    .sort((x, y) => x.inicio - y.inicio || (x.rama === "varones" ? -1 : 1));

  let html = "";
  let dia = "";
  for (const c of lista) {
    const d = DIA(c.inicio);
    if (d !== dia) {
      dia = d;
      html += `<h3 class="dia-t">${escapar(d)}</h3>`;
    }
    const listo = c.a && c.b;
    const rama = c.rama === "varones" ? "Varones" : "Damas";
    const gana = (club) => (c.ganador && c.ganador === club ? " gana" : "");
    html += `
      <button class="cruce${c.envivo ? " envivo" : ""}" data-id="${c.id}" ${listo ? "" : "disabled"}>
        <div class="cab"><span>${HORA(c.inicio)} · ${rama} · ${escapar(c.nombreRonda)}</span>${chipEstado(c)}</div>
        <div class="fila${gana(c.a)}"><span class="n">${escapar(c.a || "Por definir")}</span><b>${listo ? c.pa : ""}</b></div>
        <div class="fila${gana(c.b)}"><span class="n">${escapar(c.b || "Por definir")}</span><b>${listo ? c.pb : ""}</b></div>
        ${c.estaticoResultado ? `<div class="nota">${escapar(c.estaticoResultado)}</div>` : ""}
      </button>`;
  }
  $("lista").innerHTML = html || '<p class="sub">No hay cruces cargados.</p>';
}

function abrirCruce(id) {
  cruceAbierto = id;
  mostrarVista("vCruce");
  pintarCruce();
  history.pushState({ cruce: id }, "", `#${id}`);
}

function setsHtml(c, p) {
  const m = leerMarcador(p.marcador);
  if (m.wo) return { a: '<span class="wo">W.O.</span>', b: "" };
  const celdas = (lado) => m.sets.map((s) => {
    const gano = s[lado] > s[1 - lado];
    return `<span class="${gano ? "g" : ""}">${s[lado]}</span>`;
  }).join("");
  return { a: celdas(0) + (m.ret ? '<span class="ret">ret.</span>' : ""), b: celdas(1) };
}

function pintarCruce() {
  const c = buscarCruce(cruceAbierto);
  if (!c) {
    mostrarVista("vLista");
    pintarLista();
    return;
  }
  const rama = c.rama === "varones" ? "Varones" : "Damas";
  $("cRonda").textContent = `${rama} · ${c.nombreRonda}`;
  $("cHora").textContent = c.inicio ? `${DIA(c.inicio)} · ${HORA(c.inicio)}` : "";

  $("marcador").innerHTML = `
    <div class="eqm${c.ganador === c.a ? " gana" : ""}"><span>${escapar(c.a)}</span></div>
    <div class="pts"><b>${c.pa}</b><i>–</i><b>${c.pb}</b><small>${chipEstado(c)}</small></div>
    <div class="eqm${c.ganador === c.b ? " gana" : ""}"><span>${escapar(c.b)}</span></div>`;

  // Acciones de la serie
  const s = c.serie;
  let acc = "";
  if (s.estado === "cerrada") {
    acc = `<div class="banda ok"><b>Serie cerrada</b><span>Ganó ${escapar(s.ganador)} · ${c.pa}-${c.pb}</span>
      <button class="btn sec" data-serie="abierta">Reabrir</button></div>`;
  } else if (c.ganador) {
    const todosJugados = c.jugados >= c.regla.total;
    if (!c.regla.todos && !s.acuerdo && !todosJugados) {
      acc = `<div class="banda oro"><b>${escapar(c.ganador)} gana la serie ${Math.max(c.pa, c.pb)}-${Math.min(c.pa, c.pb)}</b>
        <span>La serie termina aquí, salvo que ambos capitanes acuerden jugar todos los partidos.</span>
        <div class="dos"><button class="btn" data-serie="cerrar">Cerrar serie</button>
        <button class="btn sec" data-serie="acuerdo">Capitanes acordaron seguir</button></div></div>`;
    } else {
      acc = `<div class="banda oro"><b>${escapar(c.ganador)} ya ganó la serie</b>
        <span>${s.acuerdo ? "Se siguen jugando por acuerdo de capitanes." : c.regla.todos && !todosJugados ? "En esta ronda se juegan todos los partidos." : "Ya se jugaron todos los partidos."}</span>
        <div class="dos"><button class="btn" data-serie="cerrar">Cerrar serie</button></div></div>`;
    }
  } else if (s.estado !== "en juego" && !c.jugados && !c.enJuego) {
    acc = `<button class="btn grande" data-serie="iniciar"><span class="punto"></span>Marcar inicio de la serie</button>`;
  }
  {
    // Cuántos partidos tienen jugadores cargados
    const lista = Torneo.partidosDe(c.rama);
    const listos = lista.filter((p) => {
      const x = c.partidos[p.id] || {};
      return x.jugadoresA && x.jugadoresB;
    }).length;
    const pub = horaPublicacion(c);
    if (listos < lista.length && s.estado !== "cerrada") {
      acc += `<div class="banda"><b>Jugadores cargados: ${listos} de ${lista.length}</b>
        <span>${pub ? `Se muestran en la página desde las ${HORA(pub)}.` : ""} Toca un partido y usa "Siguiente" para cargar la llave completa.</span></div>`;
    }
  }
  $("serieAcciones").innerHTML = acc;

  // Partidos por categoría
  const grupos = {};
  for (const p of Torneo.partidosDe(c.rama)) (grupos[p.cat] = grupos[p.cat] || []).push(p);
  let html = "";
  for (const [cat, lista] of Object.entries(grupos)) {
    html += `<div class="cat"><h3>${escapar(cat === "Damas" ? "Partidos" : cat)}</h3>`;
    for (const p of lista) {
      const r = c.partidos[p.id] || { estado: "por jugar" };
      const sets = setsHtml(c, r);
      const est = r.estado === "terminado" ? "fin" : r.estado === "en juego" ? "juego" : "";
      const etiqueta = r.estado === "terminado" ? "" : r.estado === "en juego" ? '<span class="chipe vivo"><i></i>En juego</span>' : "";
      html += `
        <button class="pt ${est}" data-p="${p.id}">
          <div class="pt-cab"><b>${escapar(p.tipo)}</b><small>${Torneo.horaTurno(c.id, p.turno)}</small>${etiqueta}${r.pendiente ? '<span class="pend">enviando</span>' : ""}</div>
          <div class="lado${r.ganador === c.a ? " g" : ""}"><span class="n"><span class="club">${escapar(corto(c.a))}</span>${r.jugadoresA ? `<em>${escapar(r.jugadoresA)}</em>` : ""}</span><span class="s">${sets.a}</span></div>
          <div class="lado${r.ganador === c.b ? " g" : ""}"><span class="n"><span class="club">${escapar(corto(c.b))}</span>${r.jugadoresB ? `<em>${escapar(r.jugadoresB)}</em>` : ""}</span><span class="s">${sets.b}</span></div>
          ${est ? "" : `<div class="cargar">${r.jugadoresA && r.jugadoresB ? "Toca para cargar el resultado" : "Toca para cargar jugadores"}</div>`}
        </button>`;
    }
    html += "</div>";
  }
  $("partidosCruce").innerHTML = html;
  const pub = horaPublicacion(c);
  $("regla").textContent = c.regla.texto + (pub && new Date() < pub ? ` Los jugadores se publican a las ${HORA(pub)}.` : "");
  $("cerrarManual").hidden = s.estado === "cerrada";
}

// ---------- Hoja inferior ----------

function abrirHoja(html) {
  $("hoja").innerHTML = `<div class="asa"></div>${html}`;
  $("hoja").hidden = false;
  $("velo").hidden = false;
  requestAnimationFrame(() => $("hoja").classList.add("on"));
}

function cerrarHoja() {
  $("hoja").classList.remove("on");
  $("velo").hidden = true;
  setTimeout(() => ($("hoja").hidden = true), 200);
}

// Editor de un partido
let ed = null;

function editarPartido(pid, pestana) {
  const c = buscarCruce(cruceAbierto);
  const p = Torneo.partidosDe(c.rama).find((x) => x.id === pid);
  const r = c.partidos[pid] || { estado: "por jugar" };
  const m = leerMarcador(r.marcador);
  const sets = [0, 1, 2].map((i) => (m.sets[i] ? m.sets[i].slice() : [null, null]));
  const lista = (t) => String(t || "").split("/").map((x) => x.trim()).filter(Boolean);
  ed = {
    c, p, estado: r.estado || "por jugar", ganador: r.ganador || "", sets, wo: m.wo, ret: m.ret, celda: null,
    jug: { a: lista(r.jugadoresA), b: lista(r.jugadoresB) },
    otro: "", // lado donde se está escribiendo un nombre que no está en la nómina
    mas: { a: false, b: false }, // mostrar jugadores de categorías mayores
  };
  // Se abre en "Jugadores" si aún faltan y el partido no empezó; si no, en "Resultado"
  const faltan = !r.jugadoresA || !r.jugadoresB;
  ed.tab = pestana || (faltan && (r.estado || "por jugar") === "por jugar" ? "jug" : "res");
  ed.original = firma();
  ed.celda = primeraVacia();
  pintarEditor();
}

// Para saber qué cambió al guardar
function firma() {
  return {
    jug: ed.jug.a.join(" / ") + "|" + ed.jug.b.join(" / "),
    res: [ed.estado, ed.ganador, escribirMarcador(ed.sets, ed.wo, ed.ret)].join("|"),
  };
}

function pestanas() {
  return `<div class="tabs">
    <button data-tab="jug" class="${ed.tab === "jug" ? "on" : ""}">Jugadores</button>
    <button data-tab="res" class="${ed.tab === "res" ? "on" : ""}">Resultado</button>
  </div>`;
}

// Guarda lo que cambió: jugadores y resultado van por separado para no pisarse
function guardarEditor() {
  const { c } = ed;
  const ahora = firma();
  const base = { cruce: c.id, partido: ed.p.id, a: c.a, b: c.b, inicio: c.inicio ? c.inicio.toISOString() : "" };
  if (ahora.jug !== ed.original.jug) {
    // Jugadores escritos a mano (no están en la nómina de su club y categoría)
    const fuera = (lado) => {
      const club = lado === "a" ? c.a : c.b;
      const nomina = Torneo.nomina(datos, club, c.rama, ed.p.cat);
      return ed.jug[lado].filter((n) => !nomina.includes(n)).join(" / ");
    };
    encolar({
      ...base, accion: "jugadores", jugadoresA: ed.jug.a.join(" / "), jugadoresB: ed.jug.b.join(" / "),
      rama: c.rama, categoria: ed.p.cat, agregadosA: fuera("a"), agregadosB: fuera("b"),
    });
  }
  if (ahora.res !== ed.original.res) {
    encolar({
      ...base,
      accion: "partido",
      estado: ed.estado,
      ganador: ed.estado === "terminado" ? ed.ganador : "",
      marcador: escribirMarcador(ed.sets, ed.wo, ed.ret),
    });
  }
}

function primeraVacia() {
  for (let i = 0; i < 3; i++) for (let l = 0; l < 2; l++) if (ed.sets[i][l] === null) return [i, l];
  return null;
}

// Ganador según los sets (al mejor de 3)
function ganadorPorSets() {
  let a = 0, b = 0;
  for (const [x, y] of ed.sets) {
    if (x === null || y === null || x === y) continue;
    if (x > y) a++;
    else b++;
  }
  if (a >= 2) return ed.c.a;
  if (b >= 2) return ed.c.b;
  return "";
}

// Hora en que la página pública empieza a mostrar los jugadores de la llave
function horaPublicacion(c) {
  if (!c.inicio) return null;
  const minutos = vivo.minutosJugadores === undefined ? 15 : Number(vivo.minutosJugadores);
  return new Date(c.inicio.getTime() - minutos * 60000);
}

function textoPublicacion(c) {
  const h = horaPublicacion(c);
  if (!h || new Date() >= h) return "ya se ven en la página";
  return `en la página desde las ${HORA(h)}`;
}

// Cuántos jugadores por lado: 2 en dobles, 1 en singles
function cupo() {
  return ed.p.tipo === "Dobles" ? 2 : 1;
}

function jugadoresHtml(lado) {
  const club = lado === "a" ? ed.c.a : ed.c.b;
  const elegidos = ed.jug[lado];
  const nomina = Torneo.nomina(datos, club, ed.c.rama, ed.p.cat);
  const escritos = elegidos.filter((n) => !nomina.includes(n));
  const chips = [...nomina, ...escritos]
    .map((n) => `<button class="jug${elegidos.includes(n) ? " on" : ""}" data-jug="${lado}" data-nom="${escapar(n)}">${escapar(n)}</button>`)
    .join("");
  // Se eligen los inscritos; si alguien no está en la lista, el árbitro escribe su nombre
  // (queda en el Registro como "Jugador agregado por árbitro" para revisarlo después)
  const otro = ed.otro === lado
    ? `<div class="otro"><input id="otroNombre" type="text" placeholder="Nombre y apellido" maxlength="50" autocomplete="off">
        <button class="btn" data-otro-ok="${lado}">Agregar</button></div>`
    : `<button class="jug mas" data-otro="${lado}">+ ${nomina.length ? "No está en la lista" : "Escribir nombre"}</button>`;
  const falta = nomina.length
    ? (escritos.length ? '<small class="sin-nom">Agregado fuera de la lista: queda registrado para revisión.</small>' : "")
    : '<small class="sin-nom">Sin nómina cargada: escribe el nombre.</small>';
  return `
    <div class="jlado">
      <div class="jt"><b>${escapar(corto(club))}</b><span>${elegidos.length}/${cupo()}</span></div>
      ${falta}
      <div class="jchips">${chips}${otro}</div>
    </div>`;
}

function elegirJugador(lado, nombre) {
  const lista = ed.jug[lado];
  const i = lista.indexOf(nombre);
  if (i >= 0) lista.splice(i, 1);
  else {
    lista.push(nombre);
    while (lista.length > cupo()) lista.shift();
  }
}

// En la pestaña Resultado: quiénes juegan
function lineaJugadores() {
  const { c } = ed;
  const a = ed.jug.a.join(" / ");
  const b = ed.jug.b.join(" / ");
  if (!a && !b) return '<p class="jlinea vacia">Aún sin jugadores: cárgalos en la pestaña Jugadores.</p>';
  return `<p class="jlinea"><b>${escapar(a || corto(c.a))}</b><i>vs</i><b>${escapar(b || corto(c.b))}</b></p>`;
}

// Pestaña Jugadores, con "Siguiente" para cargar la llave entera
function pintarEditorJugadores() {
  const { c, p } = ed;
  const titulo = c.rama === "damas" ? p.tipo : `${p.cat} · ${p.tipo}`;
  const lista = Torneo.partidosDe(c.rama);
  const n = lista.findIndex((x) => x.id === p.id);
  abrirHoja(`
    <div class="h-cab"><div><small>${escapar(c.a)} vs ${escapar(c.b)} · ${n + 1} de ${lista.length}</small><h2>${escapar(titulo)}</h2></div>
      <span class="hora">${Torneo.horaTurno(c.id, p.turno)}</span></div>
    ${pestanas()}
    <div class="et">Jugadores <span>${escapar(textoPublicacion(c))}</span></div>
    <div class="jugadores">${jugadoresHtml("a")}${jugadoresHtml("b")}</div>
    <p class="error" id="edError"></p>
    <div class="h-pie tres">
      <button class="btn sec" data-h="cancelar">Cancelar</button>
      <button class="btn sec" data-h="guardar">Guardar</button>
      ${n < lista.length - 1 ? '<button class="btn" data-h="guardarsig">Siguiente ›</button>' : '<button class="btn" data-h="guardar">Listo</button>'}
    </div>`);
}

function pintarEditor() {
  if (ed.tab === "jug") return pintarEditorJugadores();
  const { c, p } = ed;
  const titulo = c.rama === "damas" ? p.tipo : `${p.cat} · ${p.tipo}`;
  const estados = [["por jugar", "Por jugar"], ["en juego", "En juego"], ["terminado", "Terminado"]];
  const cols = ["Set 1", "Set 2", "Súper TB"];

  const celda = (i, l) => {
    const v = ed.sets[i][l];
    const activa = ed.celda && ed.celda[0] === i && ed.celda[1] === l;
    return `<button class="celda${activa ? " act" : ""}" data-celda="${i},${l}" ${ed.wo ? "disabled" : ""}>${v === null ? "" : v}</button>`;
  };

  let pad = "";
  if (ed.celda && !ed.wo) {
    const max = ed.celda[0] === 2 ? 20 : 7;
    const nums = Array.from({ length: max + 1 }, (_, n) => `<button data-num="${n}">${n}</button>`).join("");
    pad = `<div class="pad${max > 7 ? " largo" : ""}">${nums}</div>`;
  }

  abrirHoja(`
    <div class="h-cab"><div><small>${escapar(c.a)} vs ${escapar(c.b)}</small><h2>${escapar(titulo)}</h2></div>
      <span class="hora">${Torneo.horaTurno(c.id, p.turno)}</span></div>

    ${pestanas()}
    ${lineaJugadores()}

    <div class="et">Estado</div>
    <div class="seg3">${estados.map(([v, t]) => `<button data-estado="${v}" class="${ed.estado === v ? "on " + v.replace(" ", "") : ""}">${t}</button>`).join("")}</div>

    <div class="et">Marcador <span>toca una casilla</span></div>
    <div class="grilla">
      <span></span>${cols.map((t) => `<span class="col">${t}</span>`).join("")}
      <span class="eqn">${escapar(corto(c.a))}</span>${[0, 1, 2].map((i) => celda(i, 0)).join("")}
      <span class="eqn">${escapar(corto(c.b))}</span>${[0, 1, 2].map((i) => celda(i, 1)).join("")}
    </div>
    ${pad}
    <div class="extras">
      <button data-extra="ret" class="${ed.ret ? "on" : ""}">Retiro</button>
      <button data-extra="wo" class="${ed.wo ? "on" : ""}">W.O.</button>
      <button data-extra="borrar">Borrar marcador</button>
    </div>

    <div class="et">Ganador</div>
    <div class="ganador">
      <button data-gana="a" class="${ed.ganador && ed.ganador === c.a ? "on" : ""}">${escapar(c.a)}</button>
      <button data-gana="b" class="${ed.ganador && ed.ganador === c.b ? "on" : ""}">${escapar(c.b)}</button>
    </div>
    <p class="error" id="edError"></p>
    <div class="h-pie">
      <button class="btn sec" data-h="cancelar">Cancelar</button>
      <button class="btn" data-h="guardar">Guardar</button>
    </div>`);
}

function tocarEditor(e) {
  const b = e.target.closest("button");
  if (!b || !ed) return;
  const { c } = ed;

  if (b.dataset.tab) {
    ed.tab = b.dataset.tab;
    ed.otro = "";
    pintarEditor();
    $("hoja").scrollTop = 0;
    return;
  } else if (b.dataset.mas) {
    ed.mas[b.dataset.mas] = true;
  } else if (b.dataset.jug) {
    elegirJugador(b.dataset.jug, b.dataset.nom);
  } else if (b.dataset.otro) {
    ed.otro = b.dataset.otro;
    pintarEditor();
    const campo = $("otroNombre");
    if (campo) campo.focus();
    return;
  } else if (b.dataset.otroOk) {
    // Nombre y apellido completos, con mayúscula inicial
    const nombre = ($("otroNombre").value || "").trim().replace(/\s+/g, " ")
      .replace(/(^|\s)(\p{Ll})/gu, (m, esp, letra) => esp + letra.toUpperCase());
    if (nombre && nombre.split(" ").length < 2) {
      $("edError").textContent = "Escribe nombre y apellido.";
      $("otroNombre").focus();
      return;
    }
    if (nombre) elegirJugador(b.dataset.otroOk, nombre);
    ed.otro = "";
  } else if (b.dataset.estado) {
    ed.estado = b.dataset.estado;
    if (ed.estado === "por jugar") ed.ganador = "";
  } else if (b.dataset.celda) {
    ed.celda = b.dataset.celda.split(",").map(Number);
  } else if (b.dataset.num !== undefined && ed.celda) {
    const [i, l] = ed.celda;
    ed.sets[i][l] = Number(b.dataset.num);
    // Pasa a la casilla siguiente
    const orden = [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]];
    const k = orden.findIndex(([x, y]) => x === i && y === l);
    ed.celda = orden.slice(k + 1).find(([x, y]) => ed.sets[x][y] === null) || null;
    if (ed.estado === "por jugar") ed.estado = "en juego";
    const g = ganadorPorSets();
    if (g) {
      ed.ganador = g;
      ed.estado = "terminado";
      ed.celda = null;
    }
  } else if (b.dataset.extra === "borrar") {
    ed.sets = [[null, null], [null, null], [null, null]];
    ed.wo = false;
    ed.ret = false;
    ed.celda = [0, 0];
  } else if (b.dataset.extra === "wo") {
    ed.wo = !ed.wo;
    if (ed.wo) { ed.ret = false; ed.celda = null; ed.estado = "terminado"; }
  } else if (b.dataset.extra === "ret") {
    ed.ret = !ed.ret;
    if (ed.ret) { ed.wo = false; ed.estado = "terminado"; }
  } else if (b.dataset.gana) {
    ed.ganador = b.dataset.gana === "a" ? c.a : c.b;
    ed.estado = "terminado";
  } else if (b.dataset.h === "cancelar") {
    ed = null;
    cerrarHoja();
    return;
  } else if (b.dataset.h === "guardar" || b.dataset.h === "guardarsig") {
    if (ed.estado === "terminado" && !ed.ganador) {
      ed.tab = "res";
      pintarEditor();
      $("edError").textContent = "Elige quién ganó el partido.";
      return;
    }
    guardarEditor();
    const lista = Torneo.partidosDe(c.rama);
    const n = lista.findIndex((x) => x.id === ed.p.id);
    if (b.dataset.h === "guardarsig" && lista[n + 1]) {
      editarPartido(lista[n + 1].id, "jug");
      $("hoja").scrollTop = 0;
    } else {
      ed = null;
      cerrarHoja();
    }
    return;
  } else {
    return;
  }
  pintarEditor();
}

// Cerrar la serie eligiendo ganador
function cerrarSerieManual() {
  const c = buscarCruce(cruceAbierto);
  const lider = c.pa > c.pb ? c.a : c.pb > c.pa ? c.b : "";
  abrirHoja(`
    <div class="h-cab"><div><small>${escapar(c.nombreRonda)}</small><h2>Cerrar la serie</h2></div></div>
    <p class="sub">Elige quién avanza. Úsalo si hubo W.O. o la serie se definió de otra forma. El marcador actual es ${c.pa}-${c.pb}.</p>
    <div class="ganador" id="cierreGana">
      <button data-cg="${escapar(c.a)}" class="${lider === c.a ? "on" : ""}">${escapar(c.a)}</button>
      <button data-cg="${escapar(c.b)}" class="${lider === c.b ? "on" : ""}">${escapar(c.b)}</button>
    </div>
    <p class="error" id="edError"></p>
    <div class="h-pie">
      <button class="btn sec" data-h="cancelar">Cancelar</button>
      <button class="btn" data-h="cerrarserie">Cerrar serie</button>
    </div>`);
  ed = null;
}

function tocarCierre(e) {
  const b = e.target.closest("button");
  if (!b || ed) return;
  if (b.dataset.cg !== undefined) {
    $("cierreGana").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
  } else if (b.dataset.h === "cancelar") {
    cerrarHoja();
  } else if (b.dataset.h === "cerrarserie") {
    const sel = $("cierreGana").querySelector(".on");
    if (!sel) {
      $("edError").textContent = "Elige quién avanza.";
      return;
    }
    accionSerie("cerrada", sel.dataset.cg);
    cerrarHoja();
  }
}

function accionSerie(estado, ganador = "", acuerdo) {
  const c = buscarCruce(cruceAbierto);
  encolar({
    accion: "serie",
    cruce: c.id,
    a: c.a,
    b: c.b,
    estado,
    ganador,
    acuerdo: acuerdo === undefined ? !!c.serie.acuerdo : acuerdo,
  });
}

// ---------- Entrada ----------

let pinTecleado = "";

function pintarPin() {
  $("pinPuntos").innerHTML = Array.from({ length: Math.max(4, pinTecleado.length) }, (_, i) =>
    `<i class="${i < pinTecleado.length ? "on" : ""}"></i>`).join("");
}

async function entrar() {
  if (!pinTecleado) return;
  $("loginError").textContent = "";
  $("teclado").classList.add("cargando");
  try {
    const r = await api.enviar({ accion: "verificar", pin: pinTecleado });
    if (!r.ok) throw new Error(r.error || "PIN incorrecto");
    guardar(CLAVES.pin, pinTecleado);
    guardar(CLAVES.rol, r.rol || "arbitro");
    guardar(CLAVES.nombre, $("nombre").value.trim());
    pinTecleado = "";
    iniciarSesion();
  } catch (e) {
    $("loginError").textContent = e.message === "Failed to fetch" ? "Sin conexión. Intenta de nuevo." : e.message;
    pinTecleado = "";
    pintarPin();
    if (navigator.vibrate) navigator.vibrate([40, 40, 40]);
  } finally {
    $("teclado").classList.remove("cargando");
  }
}

function salir(mensaje) {
  try { localStorage.removeItem(CLAVES.pin); } catch (e) { /* nada */ }
  mostrarVista("vLogin");
  $("loginError").textContent = mensaje || "";
  pintarPin();
}

function iniciarSesion() {
  const id = location.hash.slice(1);
  if (id && buscarCruce(id)) {
    cruceAbierto = id;
    mostrarVista("vCruce");
  } else {
    mostrarVista("vLista");
  }
  pintar();
  actualizar();
}

// ---------- Eventos ----------

$("teclado").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const n = b.dataset.n;
  if (n === "borrar") pinTecleado = pinTecleado.slice(0, -1);
  else if (n === "ok") return entrar();
  else if (pinTecleado.length < 8) pinTecleado += n;
  pintarPin();
});

document.addEventListener("keydown", (e) => {
  if ($("vLogin").hidden || document.activeElement === $("nombre")) return;
  if (/^\d$/.test(e.key) && pinTecleado.length < 8) pinTecleado += e.key;
  else if (e.key === "Backspace") pinTecleado = pinTecleado.slice(0, -1);
  else if (e.key === "Enter") return entrar();
  pintarPin();
});

$("lista").addEventListener("click", (e) => {
  const b = e.target.closest(".cruce");
  if (b && !b.disabled) abrirCruce(b.dataset.id);
});

$("partidosCruce").addEventListener("click", (e) => {
  const b = e.target.closest(".pt");
  if (b) editarPartido(b.dataset.p);
});

$("serieAcciones").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const c = buscarCruce(cruceAbierto);
  const accion = b.dataset.serie;
  if (accion === "iniciar") accionSerie("en juego");
  else if (accion === "cerrar") accionSerie("cerrada", c.ganador);
  else if (accion === "acuerdo") accionSerie("en juego", "", true);
  else if (accion === "abierta") accionSerie("abierta", "");
});

$("cerrarManual").addEventListener("click", cerrarSerieManual);
$("hoja").addEventListener("click", (e) => (ed ? tocarEditor(e) : tocarCierre(e)));
$("hoja").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.target.id !== "otroNombre") return;
  e.preventDefault();
  const ok = $("hoja").querySelector("[data-otro-ok]");
  if (ok) ok.click();
});
$("velo").addEventListener("click", () => { ed = null; cerrarHoja(); });
$("volver").addEventListener("click", () => history.back());
$("salir").addEventListener("click", () => salir());

window.addEventListener("popstate", () => {
  cerrarHoja();
  ed = null;
  if (!leer(CLAVES.pin, "")) return;
  const id = location.hash.slice(1);
  if (id && buscarCruce(id)) {
    cruceAbierto = id;
    mostrarVista("vCruce");
  } else {
    mostrarVista("vLista");
  }
  pintar();
});

document.addEventListener("visibilitychange", () => { if (!document.hidden) actualizar(); });
window.addEventListener("online", () => { sinSenal = false; enviar(); });

// ---------- Inicio ----------

$("nombre").value = leer(CLAVES.nombre, "");
pintarPin();

if (!api.activa()) {
  $("loginAviso").innerHTML = 'Todavía no está conectada la planilla de resultados. Para probar, abre <a href="?demo">la versión de prueba</a> (PIN 2026 árbitros, 2027 director).';
}
if (api.demo) {
  document.body.classList.add("demo");
  $("loginAviso").textContent = "Versión de prueba: lo que cargues queda solo en este celular. PIN 2026 árbitros, 2027 director.";
}

fetch("datos.json", { cache: "no-store" })
  .then((r) => r.json())
  .then((json) => {
    datos = json;
    if (leer(CLAVES.pin, "")) iniciarSesion();
    else mostrarVista("vLogin");
    setInterval(actualizar, (CONFIG_VIVO.refrescoArbitros || 15) * 1000);
    setInterval(pintar, 30000); // el "en vivo" por horario cambia con la hora
  })
  .catch(() => {
    mostrarVista("vLogin");
    $("loginError").textContent = "No se pudo cargar el torneo. Revisa la señal y recarga.";
  });
