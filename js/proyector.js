// Copa Interclubes 2026 · cuadros para proyectar en pantalla grande
//
// Muestra las llaves de varones y damas con el marcador de cada cruce
// (partidos ganados por club). Lee datos.json una vez y los resultados en
// vivo de la planilla de árbitros cada pocos segundos, igual que la página
// pública (ver torneo.js). No muestra nombres de jugadores.
//
// Vistas: ?vista=ambos (por defecto), varones, damas o alternar.
// Teclas: F pantalla completa · 1 ambos · 2 varones · 3 damas · 4 alternar.

const $ = (id) => document.getElementById(id);
const ZONA = "America/Santiago";
const VISTAS = ["ambos", "varones", "damas", "alternar"];
const SEGUNDOS_ALTERNAR = 25;

let datos = null;
let vivo = null;
let ultimaLectura = null;
let falloLectura = false;
let vista = (new URLSearchParams(location.search).get("vista") || "ambos").toLowerCase();
if (!VISTAS.includes(vista)) vista = "ambos";
let ramaAlternada = "varones";

// Columnas que se dibujan de cada rama. Varones parte en cuartos: el único
// octavo que se jugó (Nacional-Palestino) va como nota bajo el cuadro.
const RAMAS = {
  varones: { titulo: "Varones", rondas: [1, 2, 3], nombres: ["Cuartos", "Semifinal", "Final"] },
  damas: { titulo: "Damas", rondas: [0, 1, 2], nombres: ["Primera ronda", "Semifinal", "Final"] },
};

// Medidas en píxeles de la escena de 1920 × 1080
const CAJA = { ancho: 270, alto: 104, separacion: 41 };

function escapar(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function corto(club) {
  const especiales = { "Stade Français": "Stade", "Club de Golf Los Leones": "Los Leones", "Club de Tenis La Reina": "La Reina", "La Reina": "La Reina" };
  if (especiales[club]) return especiales[club];
  return String(club || "").replace(/^(Club de Golf|Club de Tenis|Club|Estadio|Stadio)\s+/, "");
}

function hora(fecha) {
  return fecha.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ZONA });
}

function dia(fecha) {
  const d = fecha.toLocaleDateString("es-CL", { weekday: "short", day: "numeric", timeZone: ZONA });
  return d.replace(".", "").replace(/^\w/, (c) => c.toUpperCase());
}

function siembra(rama, club) {
  const i = ((datos.sembrados || {})[rama] || []).indexOf(club);
  return i >= 0 ? String(i + 1) : "";
}

// ---------- Un cruce ----------

function marcadorEstatico(texto) {
  const m = /^(\d+)\s*-\s*(\d+)$/.exec(String(texto || "").trim());
  return m ? [m[1], m[2]] : null;
}

function filaEquipo(rama, club, puntos, clase) {
  const nombre = club ? corto(club) : "Por definir";
  const s = club ? siembra(rama, club) : "";
  return `<div class="eq ${clase}${club ? "" : " vacio"}">
    <span class="s">${s}</span><span class="n">${escapar(nombre)}</span><span class="p">${escapar(puntos)}</span>
  </div>`;
}

function cajaCruce(rama, a, b, cruce, resultado, x, y) {
  let meta = "";
  let pa = "", pb = "";
  let estado = "pendiente";

  if (cruce) {
    const hayMarcador = cruce.jugados > 0 || cruce.envivo;
    const estatico = marcadorEstatico(cruce.estaticoResultado || resultado);
    if (hayMarcador) {
      pa = cruce.pa;
      pb = cruce.pb;
    } else if (estatico) {
      [pa, pb] = estatico;
    }

    if (cruce.envivo) {
      estado = "envivo";
      const cuenta = cruce.jugados ? ` · ${cruce.jugados} de ${cruce.regla.total} jugados` : " · comenzando";
      meta = `<span class="vivo"><i></i>En vivo</span>${cuenta}`;
    } else if (cruce.ganador && (cruce.terminada || !a || !b)) {
      estado = "listo";
      const wo = /w\.?\s*o/i.test(cruce.estaticoResultado || resultado || "");
      meta = wo ? "Ganó por W.O." : "Terminado";
    } else if (a && b && cruce.jugados) {
      // Serie a medias (p. ej. falta cargar un partido)
      estado = "listo";
      meta = `${cruce.jugados} de ${cruce.regla.total} jugados`;
    } else if (a && b) {
      estado = "listo";
      meta = cruce.inicio ? `${dia(cruce.inicio)} · ${hora(cruce.inicio)}` : "Por jugar";
    } else if (cruce.inicio) {
      meta = `${dia(cruce.inicio)} · ${hora(cruce.inicio)}`;
    }
  }

  const ganador = cruce && cruce.ganador;
  const cerrado = cruce && cruce.terminada;
  const clase = (club) => (ganador && club === ganador ? "gana" : ganador && cerrado ? "pierde" : "");

  return `<div class="cruce ${estado}" style="left:${x}px;top:${y}px;width:${CAJA.ancho}px">
    ${meta ? `<div class="meta">${meta}</div>` : ""}
    ${filaEquipo(rama, a, pa, clase(a))}
    ${filaEquipo(rama, b, pb, clase(b))}
  </div>`;
}

// ---------- Un cuadro (una rama) ----------

function dibujarRama(rama, ancho, alto) {
  const conf = RAMAS[rama];
  const armado = Torneo.armarCuadro(datos, vivo, rama);
  const buscar = (r, l) => armado.cruces.find((c) => c.ronda === r && c.llave === l);

  const sep = Math.max(CAJA.separacion, (ancho - 3 * CAJA.ancho) / 2);
  const colX = (c) => c * (CAJA.ancho + sep);
  // Espacio arriba para la etiqueta de cada cruce y abajo para la nota de octavos
  const arriba = 26;
  const abajo = rama === "varones" ? 44 : 10;
  const util = alto - arriba - abajo;
  const centroY = (c, i) => arriba + ((i + 0.5) * util) / (4 >> c);

  let cajas = "";
  let lineas = "";

  conf.rondas.forEach((r, c) => {
    const n = 4 >> c;
    for (let l = 0; l < n; l++) {
      const a = armado.rondas[r][2 * l] || "";
      const b = armado.rondas[r][2 * l + 1] || "";
      const cruce = buscar(r, l);
      const resultado = (armado.resultados[r] || [])[l] || "";
      const x = colX(c);
      const y = centroY(c, l);
      cajas += cajaCruce(rama, a, b, cruce, resultado, x, y);

      if (c < 2) {
        const xm = x + CAJA.ancho + sep / 2;
        const yp = centroY(c + 1, l >> 1);
        const ok = cruce && cruce.ganador && cruce.terminada ? ' class="ok"' : "";
        lineas += `<path${ok} d="M${x + CAJA.ancho},${y} H${xm} V${yp} H${colX(c + 1)}"/>`;
      }
    }
  });

  // Campeón, debajo de la final
  const ultima = armado.rondas[armado.rondas.length - 1][0] || "";
  const yFinal = centroY(2, 0);
  const altoCampeon = 104;
  const yCampeon = yFinal + CAJA.alto / 2 + 44 + altoCampeon / 2;
  cajas += `<div class="campeon${ultima ? " listo" : ""}" style="left:${colX(2)}px;top:${yCampeon}px;width:${CAJA.ancho}px;height:${altoCampeon}px">
    <div class="t">🏆 CAMPEÓN</div>
    <div class="n">${escapar(ultima ? corto(ultima) : "Por definir")}</div>
  </div>`;

  // Varones: el único octavo de final que se jugó
  let previa = "";
  if (rama === "varones") {
    const octavos = armado.cruces.filter((c) => c.ronda === 0);
    previa = octavos
      .map((c) => {
        const est = marcadorEstatico(c.estaticoResultado);
        const pa = c.jugados ? c.pa : est ? est[0] : "";
        const pb = c.jugados ? c.pb : est ? est[1] : "";
        const nom = (club) => (club === c.ganador ? `<b>${escapar(corto(club))}</b>` : escapar(corto(club)));
        const marcador = pa !== "" ? `<span class="m">${pa} – ${pb}</span>` : "vs";
        const vivoTxt = c.envivo ? '<span class="vivo"><i></i>En vivo</span>' : "";
        return `<span>Octavos:</span> ${vivoTxt} ${nom(c.a)} ${marcador} ${nom(c.b)}`;
      })
      .join(" · ");
    if (previa) previa = `<div class="previa">${previa}</div>`;
  }

  return `
    <div class="rondas" style="grid-template-columns:${conf.nombres.map(() => `${CAJA.ancho}px`).join(` ${sep}px `)}">
      ${conf.nombres.map((n, i) => `<div style="grid-column:${2 * i + 1}">${n}</div>`).join("")}
    </div>
    <div class="llaves" style="width:${ancho}px;height:${alto}px">
      <svg viewBox="0 0 ${ancho} ${alto}" preserveAspectRatio="none">${lineas}</svg>
      ${cajas}
      ${previa}
    </div>`;
}

// ---------- Pantalla ----------

function ramasVisibles() {
  if (vista === "varones" || vista === "damas") return [vista];
  if (vista === "alternar") return [ramaAlternada];
  return ["varones", "damas"];
}

function mostrar() {
  if (!datos) return;
  const caja = $("paneles");
  const total = caja.clientWidth;
  const ramas = ramasVisibles();
  const solo = ramas.length === 1;
  // Con una sola rama el cuadro se agranda
  // (lo que permita el alto: 4 cruces por columna, títulos y notas)
  const altoNecesario = 58 + 34 + 26 + 26 + 44 + 4 * (CAJA.alto + 36);
  const escala = solo ? Math.min(1.4, caja.clientHeight / altoNecesario) : 1;
  const separacion = 40;
  const anchoPanel = (solo ? total : (total - separacion) / 2) / escala;
  const altoTitulo = 58 + 34;
  const altoLlaves = caja.clientHeight / escala - altoTitulo - 26;
  const ancho = solo ? Math.min(anchoPanel, 3 * CAJA.ancho + 2 * 120) : anchoPanel;

  caja.innerHTML = ramas
    .map((rama) => {
      const rg = rama === "varones" ? "Gana el primero en llegar a 7" : "Gana quien gane 2";
      // Con una rama sola, el cuadro se dibuja más chico y se agranda centrado
      const interior = `<h2>${RAMAS[rama].titulo} <small>${rg}</small></h2>${dibujarRama(rama, ancho, altoLlaves)}`;
      if (solo) {
        const izq = (total - ancho * escala) / 2;
        return `<section class="panel"><div class="zoom" style="width:${ancho}px;left:${izq}px;transform:scale(${escala})">${interior}</div></section>`;
      }
      return `<section class="panel">${interior}</section>`;
    })
    .join("");

  mostrarPie();
}

function mostrarPie() {
  const ahora = new Date();
  const cruces = Torneo.todosLosCruces(datos, vivo, ahora);
  const enVivo = cruces.filter((c) => c.envivo);
  let izquierda;
  if (enVivo.length) {
    izquierda = `<span><span class="g">En juego:</span> ${enVivo
      .map((c) => `<b>${escapar(corto(c.a) || "Por definir")} ${c.pa} – ${c.pb} ${escapar(corto(c.b) || "Por definir")}</b>${c.rama === "damas" ? " (damas)" : ""}`)
      .join(" · ")}</span>`;
  } else {
    const futuros = cruces.filter((c) => !c.terminada && c.inicio && c.inicio > ahora).sort((x, y) => x.inicio - y.inicio);
    if (futuros.length) {
      const primero = futuros[0].inicio.getTime();
      const juntos = futuros.filter((c) => c.inicio.getTime() === primero);
      const nombres = [...new Set(juntos.map((c) => `${c.nombreRonda.toLowerCase()} ${c.rama}`))].join(" y ");
      const fecha = futuros[0].inicio.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long", timeZone: ZONA });
      izquierda = `<span><span class="g">Próximo:</span> <b>${escapar(nombres.replace(/^\w/, (x) => x.toUpperCase()))}</b> · ${escapar(fecha)}, ${hora(futuros[0].inicio)}</span>`;
    } else {
      izquierda = "<span>Copa Interclubes 2026 · Club Stade Français</span>";
    }
  }
  $("pie").innerHTML = `${izquierda}<span>Resultados en vivo: <b>jguerra96.github.io/copa-interclubes-2026</b></span>`;
}

function reloj() {
  $("reloj").textContent = hora(new Date());
  let texto = "Cuadros";
  if (ultimaLectura) texto = `${falloLectura ? "Sin conexión · último dato" : "Actualizado"} ${hora(ultimaLectura)}`;
  else if (!Torneo.api.activa()) texto = "Resultados de datos.json";
  $("act").textContent = texto;
}

// La escena mide 1920 × 1080 y se escala para llenar la ventana
function ajustar() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  $("escena").style.transform = `translate(-50%, -50%) scale(${s})`;
}

async function traerVivo() {
  if (!Torneo.api.activa()) return;
  try {
    const r = await Torneo.api.estado();
    if (r && r.ok !== false) {
      vivo = r;
      ultimaLectura = new Date();
      falloLectura = false;
      mostrar();
    }
  } catch (e) {
    falloLectura = !!ultimaLectura; // se mantiene lo último que llegó
  }
  reloj();
}

function cambiarVista(nueva) {
  vista = nueva;
  const url = new URL(location.href);
  if (nueva === "ambos") url.searchParams.delete("vista");
  else url.searchParams.set("vista", nueva);
  history.replaceState(null, "", url);
  mostrar();
}

function pantallaCompleta() {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
}

document.addEventListener("keydown", (e) => {
  if (e.key === "f" || e.key === "F") pantallaCompleta();
  const i = ["1", "2", "3", "4"].indexOf(e.key);
  if (i >= 0) cambiarVista(VISTAS[i]);
});
document.addEventListener("click", pantallaCompleta);
document.addEventListener("fullscreenchange", () => document.body.classList.toggle("completa", !!document.fullscreenElement));

// El puntero y la ayuda se esconden tras unos segundos sin mover el mouse
let quieto;
function moverse() {
  document.body.classList.remove("quieto");
  clearTimeout(quieto);
  quieto = setTimeout(() => document.body.classList.add("quieto"), 4000);
}
document.addEventListener("mousemove", moverse);
moverse();

addEventListener("resize", ajustar);
ajustar();
reloj();
setInterval(reloj, 1000);

fetch("datos.json", { cache: "no-store" })
  .then((r) => r.json())
  .then((json) => {
    datos = json;
    mostrar();
    traerVivo();
    setInterval(traerVivo, (CONFIG_VIVO.refrescoPublico || 20) * 1000);
    setInterval(mostrar, 60000); // el "en vivo" por horario cambia con la hora
    setInterval(() => {
      if (vista !== "alternar") return;
      ramaAlternada = ramaAlternada === "varones" ? "damas" : "varones";
      mostrar();
    }, SEGUNDOS_ALTERNAR * 1000);
    // Si la pantalla estuvo apagada, al volver se actualiza de inmediato
    document.addEventListener("visibilitychange", () => !document.hidden && traerVivo());
  })
  .catch(() => {
    $("paneles").innerHTML = '<p class="act">No se pudieron cargar los cuadros. Recarga la página.</p>';
  });
