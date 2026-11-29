// Copa Interclubes 2026 · página pública
// Los cuadros, nóminas, resultados, programa y aviso se leen desde datos.json.
// Para actualizar la página basta con editar ese archivo.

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
let rama = "varones";
let ronda = 0;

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

function mostrarCuadro() {
  const cuadro = datos.cuadros[rama];
  const rondas = cuadro.rondas;
  const totalRondas = rondas.length - 1;
  if (ronda >= totalRondas) ronda = 0;

  $("tVar").classList.toggle("on", rama === "varones");
  $("tDam").classList.toggle("on", rama === "damas");

  $("rondas").innerHTML = RONDAS_CORTO[rama]
    .map((nombre, i) => `<button data-r="${i}" class="${i === ronda ? "on" : ""}">${nombre}</button>`)
    .join("");

  const equipos = rondas[ronda];
  const siguiente = rondas[ronda + 1];
  const resultados = cuadro.resultados[ronda] || [];
  let html = "";

  for (let llave = 0; llave < equipos.length / 2; llave++) {
    const ganador = siguiente[llave];
    html += `
      <div class="partido">
        <div class="cab">
          <span>${RONDAS[rama][ronda]} · Llave ${llave + 1}</span>
          <span class="res">${escapar(resultados[llave] || "")}</span>
        </div>
        ${equipoHtml(equipos[2 * llave], ganador)}
        ${equipoHtml(equipos[2 * llave + 1], ganador)}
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

function mostrarPrograma() {
  $("dias").innerHTML = (datos.programa || [])
    .map((dia) => {
      const filas = (dia.items || [])
        .map((item) => {
          const lugar = lugarVisible(item.lugar);
          return `
          <div class="fila">
            <div class="h">${escapar(item.hora)}</div>
            <div class="t">${escapar(item.texto)}${lugar ? `<span class="l">${escapar(lugar)}</span>` : ""}</div>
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

$("tVar").addEventListener("click", () => { rama = "varones"; ronda = 0; mostrarCuadro(); });
$("tDam").addEventListener("click", () => { rama = "damas"; ronda = 0; mostrarCuadro(); });
$("rondas").addEventListener("click", (e) => {
  const boton = e.target.closest("button");
  if (!boton) return;
  ronda = Number(boton.dataset.r);
  mostrarCuadro();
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

// ---------- Mapa ----------
// Se inserta el SVG en la página para que use las mismas tipografías y animaciones.

fetch("img/mapa.svg")
  .then((respuesta) => respuesta.text())
  .then((svg) => { $("plano").innerHTML = svg; })
  .catch(() => {}); // si falla, queda la imagen normal

// ---------- Carga ----------

fetch("datos.json", { cache: "no-store" })
  .then((respuesta) => respuesta.json())
  .then((json) => {
    datos = json;
    // Llegada y estacionamiento se muestran solo si "mostrarLlegada" es true en datos.json.
    document.body.classList.toggle("sin-llegada", datos.mostrarLlegada !== true);
    mostrarAviso();
    mostrarCuadro();
    mostrarNominas();
    mostrarPrograma();
    marcarSeccion();
  })
  .catch(() => {
    $("partidos").innerHTML = '<p class="sub">No se pudieron cargar los cuadros. Vuelve a abrir la página en un momento.</p>';
  });
