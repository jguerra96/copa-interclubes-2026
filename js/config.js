// Copa Interclubes 2026 · configuración de resultados en vivo
//
// API: dirección de la aplicación web de Apps Script (termina en /exec).
// Mientras esté vacía, la página pública funciona igual que antes y solo
// muestra "EN VIVO" según el horario. Ver resultados-en-vivo/INSTRUCCIONES.md.

const CONFIG_VIVO = {
  api: "https://script.google.com/macros/s/AKfycbyDOwuiOx76m4UEXDfNTpTuBZvmIfUrP-ip0nQq7CxU2xZPcX8EKI-Sm7sN10ktYcni/exec",

  // Cada cuánto se actualiza la página (en segundos)
  refrescoPublico: 20,
  refrescoArbitros: 15,

  // Horas que dura un cruce desde su inicio, para el "EN VIVO" por horario
  duracionHoras: 4.5,

  // Inicio de cada cruce. Clave = rama-ronda-llave, igual que en datos.json
  // (V = varones, D = damas; ronda 0 = octavos varones / primera ronda damas).
  // "programa" sirve para marcar EN VIVO la fila del programa: día, hora y
  // una palabra que aparece en el texto de esa fila.
  cruces: {
    "V-0-6": { inicio: "2026-12-04T17:00:00-03:00", programa: ["Viernes 4 dic", "17:00", "Nacional"] },
    "V-1-2": { inicio: "2026-12-04T17:00:00-03:00", programa: ["Viernes 4 dic", "17:00", "La Reina"] },
    "V-1-1": { inicio: "2026-12-05T09:00:00-03:00", programa: ["Sábado 5 dic", "9:00", "Croata"] },
    "V-1-3": { inicio: "2026-12-05T09:00:00-03:00", programa: ["Sábado 5 dic", "9:00", "Israelita"] },
    "V-1-0": { inicio: "2026-12-05T13:30:00-03:00", programa: ["Sábado 5 dic", "13:30", "Stade"] },
    "V-2-0": { inicio: "2026-12-06T11:00:00-03:00", programa: ["Domingo 6 dic", "11:00", "Stade Français / Club de Golf Los Leones"] },
    "V-2-1": { inicio: "2026-12-06T11:00:00-03:00", programa: ["Domingo 6 dic", "11:00", "Club de Tenis La Reina / Stadio Italiano"] },
    "V-3-0": { inicio: "2026-12-07T17:00:00-03:00", programa: ["Lunes 7 dic", "17:00", "Final"] },

    "D-0-0": { inicio: "2026-12-05T09:00:00-03:00", programa: ["Sábado 5 dic", "9:00", "Italiano"] },
    "D-0-1": { inicio: "2026-12-05T09:00:00-03:00", programa: ["Sábado 5 dic", "9:00", "Israelita"] },
    "D-0-2": { inicio: "2026-12-05T13:30:00-03:00", programa: ["Sábado 5 dic", "13:30", "Croata"] },
    "D-0-3": { inicio: "2026-12-05T13:30:00-03:00", programa: ["Sábado 5 dic", "13:30", "Providencia"] },
    "D-1-0": { inicio: "2026-12-06T11:00:00-03:00", programa: ["Domingo 6 dic", "11:00", "Stadio Italiano / Club Palestino"] },
    "D-1-1": { inicio: "2026-12-06T11:00:00-03:00", programa: ["Domingo 6 dic", "11:00", "Estadio Croata / Estadio Nacional"] },
    "D-2-0": { inicio: "2026-12-07T17:00:00-03:00", programa: ["Lunes 7 dic", "17:00", "Final"] },
  },
};
