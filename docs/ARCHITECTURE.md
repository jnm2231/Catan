# Arquitectura Técnica (`ARCHITECTURE.md`)

## 1. Visión general

El sistema sigue una arquitectura **cliente ligero + servidor autoritativo en el borde + motor de reglas puro**, empaquetado en un monorepo `pnpm` con TypeScript en modo estricto.

```text
catan/
├── packages/
│   ├── geometry/   # @catan/geometry — Coordenadas axiales, IDs canónicos, topología y rutas
│   ├── protocol/   # @catan/protocol — Contratos Zod HTTP/WebSocket y códigos de error
│   └── engine/     # @catan/engine   — Motor determinista, PRNG, estado y composición de reglas
├── apps/
│   ├── web/        # @catan/web      — Cliente React + Vite + Zustand + renderizado SVG/CSS
│   └── worker/     # @catan/worker   — Cloudflare Worker (Static Assets) + GameRoom Durable Object
└── tests/
    └── e2e/        # Pruebas Playwright multijugador con múltiples contextos independientes
```

## 2. Separación de responsabilidades

| Paquete / App | Responsabilidad | Dependencias permitidas |
|---|---|---|
| `@catan/geometry` | Coordenadas axiales `(q, r)`, identificadores canónicos de losetas/vértices/aristas y grafos de conectividad. | Ninguna dependencia externa en runtime. |
| `@catan/protocol` | Esquemas Zod para API REST, mensajes WebSocket, errores tipados y versiones de protocolo. | `zod`. |
| `@catan/engine` | Estado de partida, máquina de estados, validación y aplicación de acciones, PRNG con semilla, proyección `PlayerView` y registro modular de reglas. | `@catan/geometry`. Prohibido importar React, DOM, Cloudflare o WebSocket. |
| `@catan/worker` | Enrutamiento HTTP/WS, autenticación de sesiones con tokens hasheados, Durable Object `GameRoom` con SQLite, WebSocket Hibernation API y Alarms. | `@catan/engine`, `@catan/protocol`, `@catan/geometry`. |
| `@catan/web` | Interfaz gráfica, gestión de sesión local, estado de UI en Zustand, renderizado SVG por capas y plugins visuales de módulos. | `react`, `zustand`, `zod`, `@catan/protocol`, `@catan/geometry` (y tipos de `@catan/engine`). |

## 3. Modelo geométrico lógico

- Tablero basado en coordenadas hexagonales axiales `(q, r)` (*pointy-top*, `s = -q - r`).
- Tres entidades diferenciadas con identificadores canónicos únicos independientes de la pantalla:
  - **Loseta**: `H:<q>,<r>`
  - **Vértice**: `V:<q>,<r>:N` o `V:<q>,<r>:S`
  - **Arista**: `E:<q>,<r>:NE`, `E:<q>,<r>:E` o `E:<q>,<r>:SE`
- Este esquema asigna exactamente 2 vértices y 3 aristas canónicas a cada celda axial, garantizando unicidad global incluso en costas, islas separadas o tableros irregulares.

## 4. Estrategia de modularidad para expansiones

El motor compila un `CompiledRuleSet` a partir de módulos declarativos (`GameModule`), evitando condicionales dispersos (`if (hasExpansion)`):
- Cada módulo declara `id`, `version`, `requires`, `conflictsWith`, `minPlayers`, `maxPlayers` y `priority`.
- Puntos de extensión: registros de terrenos/recursos/piezas/costes/escenarios, hooks de preparación (`setup`), flujo de turno (`turnFlow`), producción (`production`), conectividad (`connectivity`), manejadores de acciones, evaluadores de victoria y proyección privada.
- Los módulos no implementados no se exponen en el registro público ni en la interfaz de configuración.

### Horizontes

El módulo `horizonsModule` amplía el continente generado en el servidor con islas, mar y dos minas. La generación usa la semilla pública del mapa. Los dados, robos y mazo mantienen fuentes independientes. El motor construye la topología con `compileRules`. En el juego base solo la tierra es jugable. La presencia de `pirateHexId` indica un mapa navegable incluso si su valor es `null` porque el pirata se retiró.

El motor guarda el turno de construcción de los barcos, el movimiento usado y la cola de elecciones de oro. Calcula las islas ocupadas a partir de los edificios de cada jugador. La proyección `navigation` incluye la reserva, aristas de construcción, movimientos por origen, destinos del pirata y la elección de oro pendiente. El `ClientModulePlugin` de Horizontes incorpora el barco al panel y traduce las posiciones autorizadas en acciones del tablero. El servidor comprueba de nuevo cada acción.

## 5. Persistencia, sincronización y alojamiento gratuito

- **Un Durable Object por sala**: identificado de forma determinista por el código de sala normalizado (`env.GAME_ROOM.idFromName(roomCode)`).
- **SQLite integrado (`ctx.storage.sql`)**: almacena metadatos de sala, jugadores (con hash SHA-256 del token de sesión), estado de partida y registro de acciones (`actionId` para idempotencia y `revision` incremental).
- **WebSocket Hibernation API** (Hito 2–3): `ctx.acceptWebSocket` y `setWebSocketAutoResponse` para reducir a cero el coste de duración cuando la sala está en espera.
- **Alarms**: multiplexan la caducidad de salas abandonadas (y temporizadores de turno opcionales en hitos posteriores).
- **Static Assets**: servidos directamente por Cloudflare Workers sin invocar al Worker en cada recurso estático, manteniendo el proyecto dentro de las cuotas gratuitas.

## 6. Capa de animaciones y feedback visual en `@catan/web`

El sistema de animaciones es 100 % visual y reactivo a diferencias entre instantáneas autoritativas (`PlayerViewDto`), sin introducir lógica temporal ni mutaciones dentro de `@catan/engine`:
- **`diffGameSnapshots` y `useAnimationManager`** (`apps/web/src/animations/`): comparan revisiones incrementales del servidor (`revision > lastRevision`), suprimiendo repeticiones en reconexiones o mensajes duplicados y separando deltas visuales temporales (`pendingViewerDelta`, `pendingPlayerDelta`) de `gameView` para actualizar los contadores al impacto.
- **Puente SVG → HTML**: `HexBoard` expone un bridge basado en `getScreenCTM()` para convertir centros de loseta al viewport independientemente de zoom, pan o tamaño de ventana.
- **Rendimiento y accesibilidad**: animaciones compuestas sobre `transform` y `opacity` mediante CSS y bucles `requestAnimationFrame` bajo demanda (inactivos cuando no hay vuelos), más selector de preferencias en cliente (`Completas`, `Reducidas`, `Desactivadas`) respetando `prefers-reduced-motion`.

## 7. Interfaz de partida adaptable

El HUD móvil y el de escritorio comparten la vista autoritativa y los controles de partida de `BoardScreen`. La distribución cambia con el tamaño y la orientación del viewport. El SVG se mantiene montado y conserva la cámara al rotar. Los gestos de puntero actualizan esa cámara local y los paneles temporales reutilizan la mano privada y los flujos de comercio existentes.

La superficie de gestos cubre el lienzo y mantiene fija la máscara degradada. El espacio entre los controles determina el encuadre. Un contenedor recorta la isla con los márgenes necesarios para el degradado. El `viewBox` del SVG abarca la isla y sus puertos. La cámara aplica la posición y el zoom a ese SVG mediante una transformación CSS, conservando la correspondencia entre posiciones del tablero, gestos y animaciones. En los paneles de comercio, los recursos se desplazan de forma independiente de la cabecera y la confirmación.

## 8. Bots experimentales

En `APP_ENV=preview` el anfitrión puede asignar hasta cinco plazas del lobby a bots. Se guardan como jugadores sin credenciales ni WebSocket, y el servidor los excluye de la elección de anfitrión. La validación de plazas y la escritura de los asientos ocurren en el mismo turno síncrono del Durable Object.

La política en `apps/worker/src/bots/` recibe la proyección del propio jugador, geometría pública y un generador seudoaleatorio independiente. Su observación omite la semilla del mapa y los textos de eventos. En partidas con bots, el servidor genera también una semilla privada e independiente para el mazo de desarrollo. La política puntúa producción y complementariedad inicial, compara costes y probabilidad de completar proyectos, estima amenazas y recursos rivales mediante información pública y mantiene un presupuesto de acciones. En Horizontes también busca rutas marítimas hasta islas sin colonizar por el bot, considera el bloqueo del pirata y resuelve las elecciones de oro. Es una primera heurística. Su fuerza frente a jugadores humanos se desconoce.

`GameRoom` usa la misma alarma persistente para caducidad y trabajo pendiente de bots. Cada paso consulta la revisión guardada, elige a un bot con una decisión legal pendiente y persiste como máximo una acción usando el mismo motor y registro que las acciones humanas. Las ofertas a humanos solo retrasan el turno del bot hasta el vencimiento de la oferta. La actividad de un bot no amplía la caducidad de la sala.
