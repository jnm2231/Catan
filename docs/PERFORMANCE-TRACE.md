# Grabador de trazas de rendimiento

En una partida de Hexia con el Worker en `APP_ENV=preview`, el anfitrión puede abrir **Herramientas de prueba → Traza de rendimiento**. Elige 30, 60 o 120 segundos, o **Manual**, y pulsa **Iniciar grabación**. Cierra el diálogo para jugar. Al volver a abrirlo, pulsa **Detener grabación** si sigue activa y luego **Descargar JSON**. Los modos con duración fija también se pueden detener antes.

Una captura finalizada queda disponible en memoria hasta iniciar otra o recargar la página. Si sales del tablero o pierdes acceso a las herramientas experimentales, se detiene la grabación. Puedes recuperar el resultado desde otro tablero de preview en el que tengas acceso a las herramientas, en la misma pestaña y sin recargar.

La descarga se genera enteramente en la pestaña. El JSON contiene únicamente los campos enumerados abajo. De las partidas solo guarda tipos de acciones y eventos, fases, turno, paso de colocación, revisión y conexión. Se excluyen identificadores y códigos de sala o jugador, tokens, alias, textos, manos, chat, URLs, coordenadas de jugadas y contenidos de mensajes. La información de navegador y sistema operativo se reduce a familia y, para el navegador, versión mayor si se reconoce.

## Formato JSON · schemaVersion 1

Los tiempos numéricos están en milisegundos. `timeMs` usa un reloj monotónico relativo al comienzo de la captura. `startedAt` y `endedAt` son marcas ISO UTC obtenidas de `performance.timeOrigin` y dicho reloj. `capture` incluye duración solicitada (`null` para manual), duración observada, motivo de finalización (`manual`, `duration`, `frame-limit` o `preview-ended`), límites y cantidad de eventos descartados.

| Campo | Contenido |
| --- | --- |
| `schemaVersion`, `hexia` | Versión del esquema, versión del paquete web, commit Git real al compilar y estado `dirty` del checkout. Sin información Git, los campos correspondientes son `null`. Un checkout modificado puede generar un cliente distinto al commit indicado. |
| `environment` | Viewport inicial en píxeles CSS y DPR medidos. Familia de navegador, versión mayor y familia de SO se infieren del agente de usuario y de señales de plataforma. Pueden faltar o ser inexactos. |
| `raf` | `firstTimestampMs` es la primera marca original de rAF. Cada elemento de `frames` guarda la siguiente marca original, el intervalo desde la anterior y `foreground`. Se conservan intervalos cero, de segundo plano y que cruzan un cambio de visibilidad. |
| `raf.statistics` | Recuento, media, extremos y percentiles P50, P90, P95 y P99 por rango más cercano. Se calculan sobre intervalos positivos enteramente en primer plano. |
| `effectiveRefresh` | Cadencia efectiva estimada de callbacks rAF, igual a 1000 dividido por el intervalo medio positivo en primer plano. |
| `jank` | Con diez intervalos positivos en primer plano se estima un intervalo base por P20. Se clasifica como jank un intervalo de al menos 1,5 veces esa base y se estima la pérdida como `max(1, round(intervalo / base) - 1)`. Contiene la base, el umbral y los totales. Cada episodio tiene un evento `jank` al final del intervalo. |
| `longTasks` | Disponibilidad de Long Tasks API. Los eventos contienen tiempo de inicio y duración, sin nombre ni atribución. Se incluyen solo tareas observadas íntegramente durante la captura. |
| `advanced` | Estado de la opción avanzada y recuento de commits de React por componente instrumentado. La cronología incluye un evento por commit y medidas de operaciones de cámara. |
| `timeline` | Eventos ordenados por `timeMs`. Cruza este campo con `raf.frames` por tiempo para correlacionar tirones y actividad. Las acciones y las revisiones usan el tiempo local de envío y de recepción, respectivamente. |

Los estados `measured`, `estimated` y `unavailable` distinguen observaciones directas, inferencias y métricas sin fuente o sin muestras suficientes. Un recuento de Long Tasks vacío con estado `measured` indica que el navegador no entregó ninguna tarea elegible. Si no se pudo activar el observador, el estado es `unavailable`.

### Eventos de la cronología

- `panel` indica si está abierto el diálogo. `visibility` registra el estado de la pestaña según Page Visibility. `viewport` guarda dimensiones y DPR en eventos de redimensionado.
- `camera` registra el estado inicial y cada cambio aplicado al SVG. `x` e `y` son desplazamientos con respecto al encuadre inicial en unidades del tablero. `scale` es el multiplicador de zoom.
- `motion` registra inicio y final de desplazamiento o zoom según el origen de entrada. Rueda agrupa eventos separados por menos de 150 ms de inactividad. Botones, foco y recentrado pueden terminar antes de la siguiente actualización del SVG. Si la captura termina durante un gesto, el final lleva `boundary: "capture-end"`.
- `game-action` contiene el tipo de la acción que se envió por el socket local. `game` registra la vista inicial y revisiones posteriores con los tipos nuevos presentes en el historial autoritativo recibido. Puede haber saltos si el cliente pierde revisiones. `connection` informa si el socket estaba conectado al principio y cada cambio posterior.
- `long-task` y `jank` son, respectivamente, mediciones del navegador y estimaciones derivadas de rAF. Un intervalo de jank comienza en `timeMs - intervalMs`.
- Con instrumentación avanzada, `component-commit` cuenta actualizaciones aplicadas por React en `HexBoard`, `TokensLayer` y `PiecesLayer`. Omite renders descartados. `operation` mide tiempo síncrono local de ajuste del viewport (`viewport-fit`) y escritura de la transformación SVG (`camera-transform`). No mide composición, pintado ni trabajo de GPU.

## Límites de medición

Ocultar el diálogo mantiene el grabador activo. En segundo plano el navegador puede reducir o suspender rAF e incluso demorar el temporizador que finaliza la captura. Los intervalos afectados quedan en el registro original y se excluyen de los agregados de primer plano. La cadencia efectiva depende del dispositivo, navegador, ahorro energético y carga. No representa la frecuencia física de la pantalla ni confirma qué fotogramas se pintaron. Una cadencia variable o una carga sostenida pueden cambiar la base y sesgar las estimaciones. Long Tasks depende del navegador y puede omitir trabajo que atraviese un límite de captura.

La captura conserva hasta 120 000 marcas de rAF en dos búferes de tamaño fijo (1 440 000 bytes, unos 1,37 MiB). Al llenarlos se detiene, también en modo manual. La cronología medida conserva los primeros 20 000 eventos, incluidos los de instrumentación avanzada. Al llenar ese cupo, `droppedEvents` cuenta los eventos posteriores y el muestreo rAF sigue hasta su propio límite. Los eventos derivados de jank se generan después de detener. La descarga asigna memoria temporal adicional para las muestras expandidas, estadísticas y JSON. Durante la grabación, los callbacks no actualizan React por muestra. Deja desactivada la instrumentación avanzada para comparaciones ordinarias.

## Pruebas locales

Compila con `pnpm build` e inicia `pnpm --filter @catan/worker dev --var APP_ENV:preview`. En otro terminal ejecuta `HEXIA_E2E_PREVIEW=1 pnpm test:e2e performance-trace.spec.ts`. Playwright usa un tablero local con bots y un alias sintético. Comprueba descarga, cierre y reapertura del diálogo, jugada autoritativa, arrastre, rueda, instrumentación avanzada, jank, Long Tasks y una captura real de 30 segundos con la API de Long Tasks deshabilitada en esa prueba. Las pruebas unitarias cubren además intervalos de segundo plano y métricas insuficientes.

En la validación de esta rama pasaron lint, tipado del monorepo y de E2E, 154 pruebas unitarias y la compilación del cliente y Worker en seco. En Chromium 158 local pasaron las dos pruebas de la traza y seis regresiones de menú, carga del tablero, colocación táctil y rotación. Se verificaron las opciones de 60 y 120 segundos en el selector. La prueba esperó el final real del temporizador de 30 segundos. Los intervalos de segundo plano se cubrieron en pruebas unitarias con muestras representativas. La suspensión real de rAF, el comportamiento en móviles físicos y la frecuencia física de la pantalla quedan fuera de esa prueba.
