// Copa Interclubes 2026 · página pública
// Los cuadros, nóminas, resultados, programa y aviso se leen desde datos.json.
// Los resultados en vivo que cargan los árbitros llegan de la planilla
// (ver torneo.js y config.js) y se suman encima de datos.json.

const RONDAS = {
  varones: ["Octavos de final", "Cuartos de final", "Semifinal", "Final"],
  damas: ["Primera ronda", "Semifinal", "Final"],
};

const RONDAS_CORTO = {
  varones: ["Octavos", "Cuartos", "Semis", "Final"],
  damas: ["1ª ronda", "Semis", "Final"],
};

const FORMATO = {
  varones: "Cada llave: 5 categorías y 13 partidos. Gana el primer equipo en llegar a 7 puntos. Sembrados 1 a 4 según resultados 2025.",
  damas: "Cada llave: 2 singles + 1 dobles. Gana el equipo que gane 2 partidos. Sembrados 1 y 2 según resultados 2025.",
};

let datos = null;
let vivo = null; // resultados en vivo (planilla de árbitros), ver torneo.js
let rama = "varones";
let ronda = 0;
let eligioRonda = false;
const abiertos = new Set(); // llaves con el detalle de partidos abierto
const cerrados = new Set(); // llaves en vivo cuyo detalle se cerró a mano

const $ = (id) => document.getElementById(id);

function escapar(texto) {
  const div = document.createElement("div");
  div.textContent = texto ?? "";
  return div.innerHTML;
}

function numeroSembrado(club) {
  const lista = datos.sembrados[rama] || [];
  return lista.indexOf(club) + 1;
}

// ---------- Cuadros ----------

function equipoHtml(club, ganador) {
  let clase = "eq";
  if (!club) clase += " vacio";
  else if (club === "BYE") clase += " bye";
  else if (ganador && ganador === club) clase += " gana";

  const sembrado = club && club !== "BYE" && ronda === 0 ? numeroSembrado(club) : 0;
  const etiqueta = sembrado
    ? `<span class="semilla">${sembrado}</span>`
    : `<span class="semilla no"></span>`;

  return `<div class="${clase}">${etiqueta}<span class="nom">${escapar(club || "Por definir")}</span></div>`;
}

function corto(club) {
  if (club === "Stade Français") return "Stade";
  return String(club || "").replace(/^(Club de Golf|Club de Tenis|Club|Estadio|Stadio)\s+/, "");
}

const SENAL_VIVO = '<span class="vivo"><i></i>En vivo</span>';

// Marcador "6-4 3-6 10-8" (equipo A primero) dado vuelta para leerlo desde el ganador
function marcadorDelGanador(marcador, ganadorEsB) {
  if (!ganadorEsB) return marcador;
  return String(marcador).replace(/(\d+)-(\d+)/g, "$2-$1");
}

// Jugadores de un partido: "Campos vs Morgado" (el ganador destacado)
function jugadoresHtml(cruce, r) {
  if (!r.jugadoresA && !r.jugadoresB) return "";
  const lado = (nombres, club) => {
    const clase = r.estado === "terminado" && r.ganador === club ? ' class="g"' : "";
    return `<span${clase}>${escapar(nombres || corto(club))}</span>`;
  };
  return `<div class="pj">${lado(r.jugadoresA, cruce.a)}<i>vs</i>${lado(r.jugadoresB, cruce.b)}</div>`;
}

function detallePartidos(cruce) {
  // Se muestran los partidos jugados, en juego, y los próximos que ya tienen jugadores
  const filas = Torneo.partidosDe(cruce.rama)
    .map((p) => ({ p, r: cruce.partidos[p.id] }))
    .filter(({ r }) => r && (r.estado === "terminado" || r.estado === "en juego" || r.jugadoresA || r.jugadoresB));
  if (!filas.length) return "";

  const lista = filas
    .map(({ p, r }) => {
      const nombre = cruce.rama === "damas" ? p.tipo : `${p.cat} · ${p.tipo}`;
      const jugadores = jugadoresHtml(cruce, r);
      if (r.estado === "en juego") {
        return `<li class="juega"><span class="pl">${escapar(nombre)}</span><span class="pw">${SENAL_VIVO}</span><span class="pm">${escapar(r.marcador || "")}</span>${jugadores}</li>`;
      }
      if (r.estado !== "terminado") {
        return `<li class="prox"><span class="pl">${escapar(nombre)}</span><span class="pw">Próximo</span><span class="pm">${Torneo.horaTurno(cruce.id, p.turno)}</span>${jugadores}</li>`;
      }
      const ganaB = r.ganador === cruce.b;
      return `<li><span class="pl">${escapar(nombre)}</span><span class="pw">${escapar(corto(r.ganador))}</span><span class="pm">${escapar(marcadorDelGanador(r.marcador || "", ganaB))}</span>${jugadores}</li>`;
    })
    .join("");

  // Abierto si alguien lo abrió, o si se está jugando y nadie lo cerró
  const abierto = abiertos.has(cruce.id) || (cruce.envivo && !cerrados.has(cruce.id)) ? " open" : "";
  return `
    <details class="detalle" data-id="${cruce.id}"${abierto}>
      <summary>Partidos <span>${cruce.jugados} de ${cruce.regla.total} jugados</span></summary>
      <ol>${lista}</ol>
    </details>`;
}

function mostrarCuadro() {
  const armado = Torneo.armarCuadro(datos, vivo, rama);
  const rondas = armado.rondas;
  const totalRondas = rondas.length - 1;
  if (ronda >= totalRondas) ronda = 0;

  $("tVar").classList.toggle("on", rama === "varones");
  $("tDam").classList.toggle("on", rama === "damas");

  const rondaEnVivo = new Set(armado.cruces.filter((c) => c.envivo).map((c) => c.ronda));
  $("rondas").innerHTML = RONDAS_CORTO[rama]
    .map((nombre, i) => `<button data-r="${i}" class="${i === ronda ? "on" : ""}${rondaEnVivo.has(i) ? " hay-vivo" : ""}">${nombre}</button>`)
    .join("");

  const equipos = rondas[ronda];
  const siguiente = rondas[ronda + 1];
  const resultados = armado.resultados[ronda] || [];
  let html = "";

  for (let llave = 0; llave < equipos.length / 2; llave++) {
    const ganador = siguiente[llave];
    const cruce = armado.cruces.find((c) => c.ronda === ronda && c.llave === llave);
    const enJuego = cruce && cruce.envivo;
    let res = resultados[llave] || "";
    if (cruce && !cruce.ganador && cruce.jugados) res = `${cruce.pa}-${cruce.pb}`;
    html += `
      <div class="partido${enJuego ? " envivo" : ""}">
        <div class="cab">
          <span>${RONDAS[rama][ronda]} · Llave ${llave + 1}</span>
          <span class="res">${enJuego ? SENAL_VIVO : ""}${escapar(res)}</span>
        </div>
        ${equipoHtml(equipos[2 * llave], ganador)}
        ${equipoHtml(equipos[2 * llave + 1], ganador)}
        ${cruce ? detallePartidos(cruce) : ""}
      </div>`;
  }
  $("partidos").innerHTML = html;

  const campeon = rondas[totalRondas][0];
  $("campeon").innerHTML = campeon
    ? `<div class="campeon"><div class="t">Campeón ${rama}</div><div class="n">${escapar(campeon)}</div></div>`
    : "";

  const clubes = datos.clubes[rama] || [];
  $("pTit").textContent = `Equipos participantes · ${clubes.length}`;
  $("chips").innerHTML = clubes
    .map((club) => {
      const n = numeroSembrado(club);
      return `<span class="chip">${n ? `<i>${n}</i>` : ""}${escapar(club)}</span>`;
    })
    .join("");

  $("formato").textContent = FORMATO[rama];
}

// ---------- En vivo ahora ----------

function crucesEnVivo() {
  // Primero los que ya tienen partidos en juego o jugados
  const actividad = (c) => c.enJuego + c.jugados + (c.serie.estado === "en juego" ? 1 : 0);
  return Torneo.todosLosCruces(datos, vivo)
    .filter((c) => c.envivo)
    .sort((x, y) => actividad(y) - actividad(x));
}

function mostrarEnVivo() {
  const lista = crucesEnVivo();
  const caja = $("envivo");
  caja.hidden = !lista.length;
  caja.innerHTML = lista
    .map((c) => {
      const rama = c.rama === "varones" ? "Varones" : "Damas";
      const marcador = c.a && c.b ? `<b>${c.pa}</b><i>–</i><b>${c.pb}</b>` : "<i>vs</i>";
      return `
        <button class="vivo-card" data-rama="${c.rama}" data-ronda="${c.ronda}">
          <div class="vc-cab">${SENAL_VIVO}<span>${rama} · ${escapar(c.nombreRonda)}</span></div>
          <div class="vc-marca">
            <span class="vc-eq">${escapar(c.a ? corto(c.a) : "Por definir")}</span>
            <span class="vc-pts">${marcador}</span>
            <span class="vc-eq">${escapar(c.b ? corto(c.b) : "Por definir")}</span>
          </div>
        </button>`;
    })
    .join("");

  // La primera vez, abrir el cuadro en la ronda que se está jugando
  if (lista.length && !eligioRonda) {
    rama = lista[0].rama;
    ronda = lista[0].ronda;
  }
}

// ---------- Equipos ----------

let ramaNomina = "varones";
let clubNomina = "";

function clubesConNomina() {
  const nominas = datos.nominas || {};
  return Object.keys(nominas).filter((club) => (nominas[club][ramaNomina] || []).length);
}

function mostrarNominas() {
  $("nVar").classList.toggle("on", ramaNomina === "varones");
  $("nDam").classList.toggle("on", ramaNomina === "damas");

  const clubes = clubesConNomina();
  if (!clubes.includes(clubNomina)) clubNomina = clubes[0] || "";

  $("clubesNom").innerHTML = clubes
    .map((club) => `<button data-c="${escapar(club)}" class="${club === clubNomina ? "on" : ""}">${escapar(club)}</button>`)
    .join("");

  if (!clubNomina) {
    $("nominas").innerHTML = '<p class="sub">Aún no hay nóminas publicadas en esta rama.</p>';
    return;
  }

  const categorias = datos.nominas[clubNomina][ramaNomina];
  $("nominas").innerHTML = categorias
    .map((cat) => {
      const jugadores = (cat.jugadores || [])
        .map((nombre, i) => `<li><span>${i + 1}</span>${escapar(nombre)}</li>`)
        .join("");
      return `
        <details class="nomina">
          <summary class="cab"><b>${escapar(cat.categoria)}</b><span>${cat.jugadores.length} jugadores</span></summary>
          <ol>${jugadores}</ol>
        </details>`;
    })
    .join("");
}

// ---------- Programa ----------

// Las canchas se muestran solo si "mostrarCanchas" es true en datos.json.
// Con false se ocultan los lugares que empiezan con "Cancha" (los datos no se borran).
function lugarVisible(lugar) {
  if (!lugar) return "";
  if (datos.mostrarCanchas === false && /^canchas?\b/i.test(lugar)) return "";
  return lugar;
}

// Una fila del programa está en vivo si coincide con un cruce en vivo
// (día, hora y palabra clave definidos en config.js)
function filaEnVivo(dia, item, enVivo) {
  return enVivo.some((c) => {
    const p = (CONFIG_VIVO.cruces[c.id] || {}).programa;
    if (!p) return false;
    const ramaOk = item.texto.toLowerCase().startsWith(c.rama);
    return ramaOk && dia.dia === p[0] && item.hora === p[1] && item.texto.includes(p[2]);
  });
}

// Enlace opcional de una fila (por ejemplo, el formulario de la inauguración)
function enlaceFila(item) {
  if (!item.link || !/^https:\/\//.test(item.link)) return "";
  return `<a class="enlace" href="${escapar(item.link)}" target="_blank" rel="noopener">${escapar(item.linkTexto || "Abrir")}</a>`;
}

function mostrarPrograma() {
  const enVivo = crucesEnVivo();
  $("dias").innerHTML = (datos.programa || [])
    .map((dia) => {
      const filas = (dia.items || [])
        .map((item) => {
          const lugar = lugarVisible(item.lugar);
          const vivoAhora = filaEnVivo(dia, item, enVivo);
          return `
          <div class="fila${vivoAhora ? " envivo" : ""}">
            <div class="h">${escapar(item.hora)}${vivoAhora ? SENAL_VIVO : ""}</div>
            <div class="t">${escapar(item.texto)}${lugar ? `<span class="l">${escapar(lugar)}</span>` : ""}${enlaceFila(item)}</div>
          </div>`;
        })
        .join("");
      const nota = dia.nota ? `<p class="nota">${escapar(dia.nota)}</p>` : "";
      return `<div class="dia"><h3>${escapar(dia.dia)}</h3>${nota}${filas}</div>`;
    })
    .join("");
}

// ---------- Aviso y fecha de actualización ----------

function mostrarAviso() {
  const aviso = $("aviso");
  aviso.textContent = datos.aviso || "";
  aviso.hidden = !datos.aviso;

  if (datos.actualizado) {
    const fecha = new Date(datos.actualizado).toLocaleString("es-CL", {
      weekday: "long",
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Santiago",
    });
    $("act").textContent = `Actualizado ${fecha}`;
  }
}

// ---------- Navegación ----------

const enlaces = document.querySelectorAll("nav.secc a");

function marcarSeccion() {
  const y = window.scrollY + 120;
  let actual = "cuadros";
  for (const id of ["cuadros", "equipos", "programa", "mapa", "info"]) {
    if (!$(id).hidden && $(id).offsetTop <= y) actual = id;
  }
  enlaces.forEach((a) => a.classList.toggle("on", a.dataset.s === actual));
}

$("tVar").addEventListener("click", () => { rama = "varones"; ronda = 0; eligioRonda = true; mostrarCuadro(); });
$("tDam").addEventListener("click", () => { rama = "damas"; ronda = 0; eligioRonda = true; mostrarCuadro(); });
$("rondas").addEventListener("click", (e) => {
  const boton = e.target.closest("button");
  if (!boton) return;
  ronda = Number(boton.dataset.r);
  eligioRonda = true;
  mostrarCuadro();
});
$("partidos").addEventListener("toggle", (e) => {
  const d = e.target;
  if (!d.matches || !d.matches("details.detalle")) return;
  if (d.open) {
    abiertos.add(d.dataset.id);
    cerrados.delete(d.dataset.id);
  } else {
    abiertos.delete(d.dataset.id);
    cerrados.add(d.dataset.id);
  }
}, true);
$("envivo").addEventListener("click", (e) => {
  const tarjeta = e.target.closest(".vivo-card");
  if (!tarjeta) return;
  rama = tarjeta.dataset.rama;
  ronda = Number(tarjeta.dataset.ronda);
  eligioRonda = true;
  mostrarCuadro();
  $("cuadros").scrollIntoView({ behavior: "smooth" });
});
$("nVar").addEventListener("click", () => { ramaNomina = "varones"; mostrarNominas(); });
$("nDam").addEventListener("click", () => { ramaNomina = "damas"; mostrarNominas(); });
$("clubesNom").addEventListener("click", (e) => {
  const boton = e.target.closest("button");
  if (!boton) return;
  clubNomina = boton.dataset.c;
  mostrarNominas();
});
window.addEventListener("scroll", marcarSeccion, { passive: true });

// ---------- Carga ----------

function mostrarTodo() {
  mostrarEnVivo();
  mostrarCuadro();
  mostrarPrograma();
}

// Resultados en vivo: se piden cada pocos segundos mientras la página esté a la vista
async function traerVivo() {
  if (!Torneo.api.activa() || document.hidden) return;
  try {
    const r = await Torneo.api.estado();
    if (r && r.ok !== false) {
      vivo = r;
      mostrarTodo();
    }
  } catch (e) {
    /* sin señal: se mantiene lo último que llegó */
  }
}

fetch("datos.json", { cache: "no-store" })
  .then((respuesta) => respuesta.json())
  .then((json) => {
    datos = json;
    // Llegada y estacionamiento se muestran solo si "mostrarLlegada" es true en datos.json.
    document.body.classList.toggle("sin-llegada", datos.mostrarLlegada !== true);
    mostrarAviso();
    mostrarEnVivo();
    mostrarCuadro();
    mostrarNominas();
    mostrarPrograma();
    marcarSeccion();

    traerVivo();
    setInterval(traerVivo, (CONFIG_VIVO.refrescoPublico || 20) * 1000);
    setInterval(mostrarTodo, 60000); // el "en vivo" por horario cambia con la hora
    document.addEventListener("visibilitychange", traerVivo);
  })
  .catch(() => {
    $("partidos").innerHTML = '<p class="sub">No se pudieron cargar los cuadros. Vuelve a abrir la página en un momento.</p>';
  });
