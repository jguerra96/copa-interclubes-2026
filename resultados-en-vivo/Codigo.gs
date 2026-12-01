/**
 * Copa Interclubes 2026 · API de resultados en vivo
 *
 * Va pegado en la planilla de resultados (Extensiones > Apps Script).
 * - La página de árbitros envía cada resultado aquí (con PIN).
 * - La página pública lee el estado cada pocos segundos.
 * - Todo queda en las hojas "Partidos" y "Series", que se pueden corregir a mano.
 *
 * Pasos en resultados-en-vivo/INSTRUCCIONES.md
 */

const HOJAS = {
  partidos: ["Cruce", "Partido", "Equipo A", "Equipo B", "Estado", "Ganador", "Marcador", "Actualizado", "Por", "Jugadores A", "Jugadores B"],
  series: ["Cruce", "Equipo A", "Equipo B", "Estado", "Ganador", "Acuerdo capitanes", "Actualizado", "Por"],
  registro: ["Fecha", "Por", "Acción", "Cruce", "Detalle"],
};
const SEGUNDOS_CACHE = 8;

/** Ejecutar una vez: crea las hojas y el PIN inicial. Se puede volver a
 *  ejecutar sin perder datos (solo reescribe los títulos y no toca el PIN). */
function configurar() {
  const libro = SpreadsheetApp.getActive();
  const nombres = { partidos: "Partidos", series: "Series", registro: "Registro" };
  Object.keys(nombres).forEach((clave) => {
    let hoja = libro.getSheetByName(nombres[clave]);
    if (!hoja) hoja = libro.insertSheet(nombres[clave]);
    hoja.getRange(1, 1, 1, HOJAS[clave].length).setValues([HOJAS[clave]]).setFontWeight("bold");
    hoja.setFrozenRows(1);
  });
  // Texto plano para que "6-4" no se convierta en fecha
  libro.getSheetByName("Partidos").getRange("A:G").setNumberFormat("@");
  libro.getSheetByName("Partidos").getRange("J:K").setNumberFormat("@");
  libro.getSheetByName("Series").getRange("A:F").setNumberFormat("@");
  let config = libro.getSheetByName("Config");
  if (!config) {
    config = libro.insertSheet("Config");
    config.getRange("A1:B1").setValues([["PIN árbitros", "2026"]]);
    config.getRange("A1").setFontWeight("bold");
    config.getRange("A3").setValue("Cambia el PIN en B1. Los árbitros lo escriben una sola vez en su celular.");
  }
  const sobra = libro.getSheetByName("Hoja 1") || libro.getSheetByName("Sheet1");
  if (sobra && libro.getSheets().length > 1) libro.deleteSheet(sobra);
}

// ---------- Web ----------

function doGet() {
  return json(leerEstado(false));
}

function doPost(e) {
  let d;
  try {
    d = JSON.parse(e.postData.contents);
  } catch (err) {
    return json({ ok: false, error: "Datos inválidos" });
  }

  if (!pinValido(d.pin)) {
    Utilities.sleep(1500); // frena a quien intente adivinar el PIN
    return json({ ok: false, error: "PIN incorrecto" });
  }
  if (d.accion === "verificar") return json({ ok: true });

  const candado = LockService.getScriptLock();
  candado.waitLock(20000);
  try {
    const ahora = new Date();
    const por = texto(d.por);
    if (d.accion === "partido") {
      if (!d.cruce || !d.partido) return json({ ok: false, error: "Falta el partido" });
      guardarFila("Partidos", [d.cruce, d.partido], [
        d.cruce, d.partido, texto(d.a), texto(d.b), texto(d.estado) || "por jugar",
        texto(d.ganador), texto(d.marcador), ahora, por, texto(d.jugadoresA), texto(d.jugadoresB),
      ]);
      registrar(ahora, por, "Partido " + d.partido, d.cruce, [d.estado, d.ganador, d.marcador].filter(String).join(" · "));
    } else if (d.accion === "serie") {
      if (!d.cruce) return json({ ok: false, error: "Falta el cruce" });
      guardarFila("Series", [d.cruce], [
        d.cruce, texto(d.a), texto(d.b), texto(d.estado), texto(d.ganador), d.acuerdo ? "sí" : "", ahora, por,
      ]);
      registrar(ahora, por, "Serie", d.cruce, [d.estado, d.ganador, d.acuerdo ? "acuerdo capitanes" : ""].filter(String).join(" · "));
    } else {
      return json({ ok: false, error: "Acción desconocida" });
    }
    SpreadsheetApp.flush();
    CacheService.getScriptCache().remove("estado");
    return json(Object.assign({ ok: true }, leerEstado(true)));
  } finally {
    candado.releaseLock();
  }
}

// ---------- Lectura ----------

function leerEstado(forzar) {
  const cache = CacheService.getScriptCache();
  if (!forzar) {
    const guardado = cache.get("estado");
    if (guardado) return JSON.parse(guardado);
  }
  const estado = { ok: true, actualizado: new Date().toISOString(), series: {}, partidos: {} };

  filas("Partidos").forEach((f) => {
    const cruce = texto(f[0]);
    const partido = texto(f[1]);
    if (!cruce || !partido) return;
    estado.partidos[cruce] = estado.partidos[cruce] || {};
    estado.partidos[cruce][partido] = {
      estado: texto(f[4]).toLowerCase() || "por jugar",
      ganador: texto(f[5]),
      marcador: texto(f[6]),
      t: fecha(f[7]),
      por: texto(f[8]),
      jugadoresA: texto(f[9]),
      jugadoresB: texto(f[10]),
    };
  });

  filas("Series").forEach((f) => {
    const cruce = texto(f[0]);
    if (!cruce) return;
    estado.series[cruce] = {
      estado: texto(f[3]).toLowerCase(),
      ganador: texto(f[4]),
      acuerdo: /^s/i.test(texto(f[5])),
      t: fecha(f[6]),
      por: texto(f[7]),
    };
  });

  cache.put("estado", JSON.stringify(estado), SEGUNDOS_CACHE);
  return estado;
}

// ---------- Ayudantes ----------

function filas(nombre) {
  const hoja = SpreadsheetApp.getActive().getSheetByName(nombre);
  if (!hoja || hoja.getLastRow() < 2) return [];
  return hoja.getRange(2, 1, hoja.getLastRow() - 1, hoja.getLastColumn()).getValues();
}

// Reemplaza la fila cuyas primeras columnas coinciden con "claves"; si no existe, la agrega
function guardarFila(nombre, claves, valores) {
  const hoja = SpreadsheetApp.getActive().getSheetByName(nombre);
  if (!hoja) throw new Error('Falta la hoja "' + nombre + '". Ejecuta configurar().');
  const datos = filas(nombre);
  for (let i = 0; i < datos.length; i++) {
    if (claves.every((c, j) => texto(datos[i][j]) === texto(c))) {
      hoja.getRange(i + 2, 1, 1, valores.length).setValues([valores]);
      return;
    }
  }
  hoja.appendRow(valores);
}

function registrar(fechaHora, por, accion, cruce, detalle) {
  const hoja = SpreadsheetApp.getActive().getSheetByName("Registro");
  if (hoja) hoja.appendRow([fechaHora, por, accion, cruce, detalle]);
}

function pinValido(pin) {
  const hoja = SpreadsheetApp.getActive().getSheetByName("Config");
  const correcto = hoja ? texto(hoja.getRange("B1").getValue()) : "";
  return !!correcto && texto(pin) === correcto;
}

function texto(v) {
  return v === null || v === undefined ? "" : String(v).trim();
}

function fecha(v) {
  return v instanceof Date ? v.toISOString() : texto(v);
}

function json(objeto) {
  return ContentService.createTextOutput(JSON.stringify(objeto)).setMimeType(ContentService.MimeType.JSON);
}
