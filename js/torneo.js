// Copa Interclubes 2026 · lógica compartida de resultados en vivo
// La usan la página pública (app.js) y la de árbitros (arbitros.js).
//
// Estado en vivo (lo entrega la API de Apps Script):
//   series:   { "V-1-2": { estado: "en juego" | "cerrada" | "abierta", ganador, acuerdo } }
//   partidos: { "V-1-2": { "Abierto-S1": { estado: "por jugar" | "en juego" | "terminado", ganador, marcador } } }
// "ganador" siempre es el nombre del club.

const Torneo = (() => {
  const NOMBRE_RONDA = {
    varones: ["Octavos de final", "Cuartos de final", "Semifinal", "Final"],
    damas: ["Primera ronda", "Semifinal", "Final"],
  };

  const TIPOS = [
    ["S1", "Singles 1"],
    ["D", "Dobles"],
    ["S2", "Singles 2"],
  ];

  // Partidos de una llave, en orden de juego por categoría
  function partidosDe(rama) {
    if (rama === "damas") {
      return TIPOS.map(([id, tipo], turno) => ({ id, cat: "Damas", tipo, turno }));
    }
    const lista = [];
    for (const cat of ["Abierto", "35+", "45+", "55+"]) {
      TIPOS.forEach(([id, tipo], turno) => lista.push({ id: `${cat}-${id}`, cat, tipo, turno }));
    }
    lista.push({ id: "65+-D", cat: "65+", tipo: "Dobles", turno: 0 });
    return lista;
  }

  function regla(rama, ronda) {
    const total = rama === "damas" ? 3 : 13;
    const meta = rama === "damas" ? 2 : 7;
    const todos = ronda === 0;
    let texto;
    if (rama === "varones") {
      texto = todos
        ? "Octavos: se juegan los 13 partidos. Gana el primero en llegar a 7."
        : "Gana el primero en llegar a 7. Ahí termina la serie, salvo que ambos capitanes acuerden jugar todos.";
    } else {
      texto = todos
        ? "Primera ronda: se juegan los 3 partidos. Gana quien gane 2."
        : "Gana quien gane 2 partidos.";
    }
    return { total, meta, todos, texto };
  }

  function idCruce(rama, ronda, llave) {
    return `${rama === "damas" ? "D" : "V"}-${ronda}-${llave}`;
  }

  function config() {
    return typeof CONFIG_VIVO === "object" ? CONFIG_VIVO : { cruces: {}, duracionHoras: 4.5 };
  }

  function inicioDe(id) {
    const c = config().cruces[id];
    return c ? new Date(c.inicio) : null;
  }

  // Hora de un turno (0, 1, 2) de un cruce: bloques de 1 h 30
  function horaTurno(id, turno) {
    const inicio = inicioDe(id);
    if (!inicio) return "";
    const t = new Date(inicio.getTime() + turno * 90 * 60000);
    return t.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Santiago" });
  }

  function contar(partidos, a, b) {
    let pa = 0, pb = 0, jugados = 0, enJuego = 0;
    for (const p of Object.values(partidos || {})) {
      if (p.estado === "en juego") enJuego++;
      if (p.estado !== "terminado") continue;
      jugados++;
      if (p.ganador === a) pa++;
      else if (p.ganador === b) pb++;
    }
    return { pa, pb, jugados, enJuego };
  }

  // Arma el cuadro de una rama combinando datos.json con el estado en vivo.
  // Devuelve rondas y resultados ya actualizados, y la lista de cruces.
  function armarCuadro(datos, vivo, rama, ahora = new Date()) {
    const base = datos.cuadros[rama];
    const rondas = base.rondas.map((r) => r.slice());
    const resultados = rondas.slice(0, -1).map((_, i) => (base.resultados[i] || []).slice());
    const series = (vivo && vivo.series) || {};
    const todosPartidos = (vivo && vivo.partidos) || {};
    const horas = config().duracionHoras || 4.5;
    const cruces = [];

    for (let r = 0; r < rondas.length - 1; r++) {
      for (let l = 0; l < rondas[r].length / 2; l++) {
        const a = rondas[r][2 * l];
        const b = rondas[r][2 * l + 1];
        if (a === "BYE" || b === "BYE") continue;

        const id = idCruce(rama, r, l);
        const serie = series[id] || {};
        const partidos = todosPartidos[id] || {};
        const rg = regla(rama, r);
        const { pa, pb, jugados, enJuego } = contar(partidos, a, b);

        let ganador = "";
        if (serie.estado === "cerrada" && serie.ganador) ganador = serie.ganador;
        else if (a && b && pa >= rg.meta) ganador = a;
        else if (a && b && pb >= rg.meta) ganador = b;

        const tieneVivo = !!(series[id] || Object.keys(partidos).length);
        const decididoAntes = !tieneVivo && !!rondas[r + 1][l];

        if (ganador) {
          rondas[r + 1][l] = ganador;
          // Sin partidos jugados (W.O. u otro motivo) no se muestra marcador
          if (!resultados[r][l] || tieneVivo) resultados[r][l] = jugados ? `${pa}-${pb}` : "";
        } else if (decididoAntes) {
          ganador = rondas[r + 1][l];
        }

        // ¿Terminó la serie?
        let terminada = decididoAntes || serie.estado === "cerrada" || jugados >= rg.total;
        if (!terminada && ganador && !rg.todos && !serie.acuerdo && !enJuego) terminada = true;

        const inicio = inicioDe(id);
        const porHorario = inicio && ahora >= inicio && ahora < new Date(inicio.getTime() + horas * 3600000);
        const marcadoInicio = serie.estado === "en juego" || enJuego > 0;
        const envivo = !terminada && (marcadoInicio || !!porHorario);

        cruces.push({
          id, rama, ronda: r, llave: l, a, b, pa, pb, jugados, enJuego,
          partidos, serie, regla: rg, ganador, terminada, envivo, inicio,
          nombreRonda: NOMBRE_RONDA[rama][r],
          estaticoResultado: decididoAntes ? resultados[r][l] || "" : "",
        });
      }
    }
    return { rondas, resultados, cruces };
  }

  function todosLosCruces(datos, vivo, ahora) {
    return [
      ...armarCuadro(datos, vivo, "varones", ahora).cruces,
      ...armarCuadro(datos, vivo, "damas", ahora).cruces,
    ];
  }

  // ---------- API ----------
  // Con ?demo en la dirección se usa una API de prueba guardada en este
  // navegador (sirve para probar sin la planilla).

  const DEMO = /[?&]demo\b/.test(location.search);
  const CLAVE_DEMO = "copa2026-demo";

  function demoLeer() {
    try {
      return JSON.parse(localStorage.getItem(CLAVE_DEMO)) || { series: {}, partidos: {} };
    } catch (e) {
      return { series: {}, partidos: {} };
    }
  }

  function demoEnviar(d) {
    const rol = String(d.pin) === "2027" ? "director" : String(d.pin) === "2026" ? "arbitro" : "";
    if (!rol) return { ok: false, error: "PIN incorrecto (en la demo: 2026 árbitros, 2027 director)" };
    if (d.accion === "verificar") return { ok: true, rol };
    const est = demoLeer();
    const ahora = new Date().toISOString();
    if (d.accion === "partido" || d.accion === "jugadores") {
      est.partidos[d.cruce] = est.partidos[d.cruce] || {};
      const antes = est.partidos[d.cruce][d.partido] || { estado: "por jugar" };
      est.partidos[d.cruce][d.partido] = d.accion === "partido"
        ? { ...antes, estado: d.estado, ganador: d.ganador || "", marcador: d.marcador || "", inicio: antes.inicio || d.inicio || "", t: ahora, por: d.por || "" }
        : { ...antes, jugadoresA: d.jugadoresA || "", jugadoresB: d.jugadoresB || "", inicio: d.inicio || "", t: ahora, por: d.por || "" };
    } else if (d.accion === "serie") {
      est.series[d.cruce] = { estado: d.estado, ganador: d.ganador || "", acuerdo: !!d.acuerdo, t: ahora, por: d.por || "" };
    }
    est.actualizado = ahora;
    try { localStorage.setItem(CLAVE_DEMO, JSON.stringify(est)); } catch (e) { /* sin almacenamiento */ }
    return { ok: true, estado: est };
  }

  // Igual que publico() en Codigo.gs: oculta jugadores hasta X minutos antes de la llave
  function ocultarJugadores(estado, minutos) {
    const copia = JSON.parse(JSON.stringify(estado));
    const ahora = Date.now();
    for (const cruce of Object.values(copia.partidos || {})) {
      for (const p of Object.values(cruce)) {
        const inicio = Date.parse(p.inicio);
        const empezo = p.estado === "en juego" || p.estado === "terminado";
        if (!empezo && !isNaN(inicio) && ahora < inicio - minutos * 60000) {
          p.jugadoresA = "";
          p.jugadoresB = "";
        }
      }
    }
    return copia;
  }

  const api = {
    demo: DEMO,
    activa: () => DEMO || !!config().api,

    // Sin PIN (página pública) los jugadores llegan ocultos hasta su hora;
    // con PIN (árbitros) llega todo.
    async estado(pin) {
      if (DEMO) {
        const est = { ok: true, minutosJugadores: 15, ...demoLeer() };
        return pin ? est : ocultarJugadores(est, 15);
      }
      if (pin) return this.enviar({ accion: "estado", pin });
      const r = await fetch(`${config().api}?accion=estado&t=${Date.now()}`, { cache: "no-store" });
      return r.json();
    },

    // POST como texto plano: así el navegador no pide permiso previo (CORS)
    async enviar(cuerpo) {
      if (DEMO) {
        await new Promise((ok) => setTimeout(ok, 300));
        return demoEnviar(cuerpo);
      }
      const r = await fetch(config().api, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(cuerpo),
      });
      return r.json();
    },
  };

  // Jugadores inscritos de un club que pueden jugar un partido de la categoría "cat".
  // Primero los de esa categoría; después los de categorías mayores, que pueden
  // bajar (un 45+ puede jugar en 35+ y Abierto). Cada uno: { nombre, cat, propio }.
  const ORDEN_CAT = ["Abierto", "35+", "45+", "55+", "65+"];

  function nomina(datos, club, rama, cat) {
    const n = ((datos.nominas || {})[club] || {})[rama] || [];
    if (rama === "damas") {
      return n.flatMap((c) => (c.jugadores || []).map((nombre) => ({ nombre, cat: c.categoria, propio: true })));
    }
    const desde = ORDEN_CAT.indexOf(cat);
    const lista = [];
    for (const c of n) {
      const i = ORDEN_CAT.indexOf(c.categoria);
      if (i < desde) continue;
      for (const nombre of c.jugadores || []) lista.push({ nombre, cat: c.categoria, propio: i === desde });
    }
    lista.sort((x, y) => Number(y.propio) - Number(x.propio) || ORDEN_CAT.indexOf(x.cat) - ORDEN_CAT.indexOf(y.cat));
    // Un mismo nombre una sola vez (el de su categoría más baja)
    const vistos = new Set();
    return lista.filter((x) => !vistos.has(x.nombre) && vistos.add(x.nombre));
  }

  return { nomina, partidosDe, regla, idCruce, inicioDe, horaTurno, armarCuadro, todosLosCruces, NOMBRE_RONDA, api, contar };
})();
