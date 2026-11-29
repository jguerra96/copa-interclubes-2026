# Copa Interclubes 2026 · página pública

Página para celular que se abre desde el QR de la credencial: cuadros, programa, mapa del club e información para jugadores.

## Archivos

- `index.html`: estructura de la página
- `css/estilos.css`: colores y tipografías de las Bases 2026
- `js/app.js`: arma los cuadros y el programa a partir de `datos.json`
- `datos.json`: cuadros, resultados, programa y aviso destacado
- `img/escudo.png`, `img/mapa.jpg`: escudo de la Copa y vista aérea del club

## Cómo actualizar

Solo hay que editar `datos.json`:

- `aviso`: texto del recuadro amarillo (vacío para ocultarlo)
- `cuadros.varones.rondas` / `cuadros.damas.rondas`: un arreglo por ronda; el equipo que avanza se escribe en la ronda siguiente
- `cuadros.*.resultados`: marcador de cada llave, por ronda (por ejemplo `"7-3"`)
- `nominas`: jugadores de cada club por rama y categoría (`"Club": { "varones": [{ "categoria": "Abierto", "jugadores": [...] }], "damas": [] }`)
- `programa`: días con sus horarios
- `actualizado`: fecha y hora de la última actualización
