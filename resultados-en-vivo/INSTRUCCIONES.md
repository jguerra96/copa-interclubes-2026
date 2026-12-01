# Resultados en vivo · Copa Interclubes 2026

Los árbitros cargan los resultados desde el celular en **arbitros.html** y la página pública se actualiza sola cada 20 segundos, con un "EN VIVO" rojo parpadeando en los cruces que se están jugando.

Los resultados se guardan en una planilla de Google tuya. Si algo falla, se puede corregir a mano en la planilla y la página lo muestra en unos 10 segundos.

## Lo que tienes que hacer (una vez, unos 10 minutos)

1. En Google Drive crea una planilla nueva llamada **Resultados Copa Interclubes 2026**.
2. En la planilla: menú **Extensiones > Apps Script**. Borra lo que aparece y pega todo el contenido de `Codigo.gs`. Guarda (ícono de disquete).
3. Arriba, en la lista de funciones, elige **configurar** y aprieta **Ejecutar**. Google pide permiso: elige tu cuenta, luego **Configuración avanzada > Ir a … (no seguro)** y **Permitir**. Es normal: el script es tuyo.
4. Vuelve a la planilla. Aparecen las hojas *Partidos*, *Series*, *Registro* y *Config*. En **Config**, celda **B1**, cambia el PIN (por defecto 2026). Usa 4 a 6 números.
5. En Apps Script: **Implementar > Nueva implementación**. Tipo: **Aplicación web**. *Ejecutar como*: **Yo**. *Quién tiene acceso*: **Cualquier persona**. Aprieta **Implementar** y copia la URL que termina en `/exec`.
6. Mándale esa URL a Claude (o pégala en `js/config.js`, en `api: ""`). Con eso queda conectada la página.

## Para los árbitros

- Link: https://jguerra96.github.io/copa-interclubes-2026/arbitros.html
- Escriben su nombre y el PIN una sola vez; el celular lo recuerda.
- Conviene agregarla a la pantalla de inicio (Compartir > Agregar a inicio).
- Eligen el cruce y tocan un partido. Arriba eligen los **jugadores** de cada equipo tocando sus nombres (salen de la nómina del club; si alguien no está o el club no tiene nómina cargada, **+ Otro** y lo escriben). Luego marcan **En juego** o tocan las casillas de los sets (el ganador se marca solo) y **Guardar**.
- Se pueden guardar solo los jugadores antes de empezar: la página pública muestra "Próximo · 16:30 · Campos vs Pérez". En juego muestra "EN VIVO · Campos vs Pérez".
- Si no hay señal, el resultado queda guardado en el celular y se envía solo cuando vuelve.
- Al llegar a 7 puntos (desde cuartos) la página ofrece **Cerrar serie** o **Capitanes acordaron seguir**. En octavos y en la primera ronda de damas se juegan todos los partidos.
- **Cerrar la serie a mano** sirve para W.O. u otros casos: se elige quién avanza.

Para probar sin la planilla: https://jguerra96.github.io/copa-interclubes-2026/arbitros.html?demo (PIN 2026). Lo que se carga ahí queda solo en ese celular; la página pública con `?demo` en el mismo celular lo muestra.

## Durante el torneo

- **Corregir algo:** edita la fila en la hoja *Partidos* o *Series*. El ganador va con el nombre exacto del club.
- **Historial:** la hoja *Registro* anota quién cargó qué y a qué hora.
- **Cambiar el PIN:** cambia Config!B1. Los árbitros tendrán que escribirlo de nuevo.
- **Antes del viernes:** borra las filas de prueba de *Partidos* y *Series* (deja los títulos).

## Cómo decide la página el "EN VIVO"

Un cruce aparece EN VIVO desde su hora de inicio (ver `js/config.js`) hasta que termina, o desde que el árbitro marca el inicio o un partido "En juego". Deja de estar en vivo cuando la serie se cierra, se juegan todos los partidos o alguien llega a 7 (2 en damas) sin partidos en juego, salvo acuerdo de capitanes.

## Si se cambia el código del script

Si ya habías pegado una versión anterior del script: reemplaza todo el código por el nuevo, guarda y ejecuta **configurar** otra vez (no borra resultados ni cambia el PIN; agrega las columnas *Jugadores A* y *Jugadores B*). Después publica la nueva versión como se explica aquí abajo.


Apps Script: **Implementar > Administrar implementaciones > (lápiz) > Versión: Nueva versión > Implementar**. Así la URL no cambia.
