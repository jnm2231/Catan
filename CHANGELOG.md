# Changelog

Todos los cambios relevantes del proyecto se documentan en este archivo siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [Semantic Versioning](https://semver.org/lang/es/).

## [Unreleased]

### Changed
- El roadmap recoge Horizontes y Dominios, aplaza la estabilización hasta después de las expansiones y separa los turnos base actuales de la futura opción de turnos emparejados.
- El arrastre y la pinza mueven la isla en una superficie SVG independiente. Se conserva el degradado vertical y lateral y se reconoce el toque de previsualización después del gesto.

### Fixed
- Al retomar una partida, Hexia espera la descarga del tablero y sus estilos. Si falla, permite recargar la sala para recuperar la plaza.
- El tablero móvil se renderiza por debajo de las fichas al acercar o arrastrar. Banco y comercio mantienen sus acciones a la vista en pantallas bajas. El marco de los dados admite totales de dos dígitos y el botón principal alterna entre tirar y terminar el turno.

### Added
- Horizontes incorpora Continente procedural para 3–6 jugadores, barcos, rutas mixtas, pirata, minas de oro y 2 PV por el primer poblado de cada jugador en cada isla menor. El objetivo admite hasta 16 PV.
- Manuales ilustrados de Mesa ampliada y Horizontes junto a las opciones de creación. El panel de construcción incluye el barco y permite elegir un origen y un destino para moverlo.
- Los bots de experimental planifican travesías, usan el pirata y eligen recursos del oro. Las salas conservan el mapa y las decisiones pendientes al volver a conectar.
- Soft clipping del tablero mediante máscaras CSS de degradado (`linear-gradient`) fijas a pantalla en los cuatro bordes en escritorio y móvil horizontal (y eje vertical en móvil vertical), revelando el fondo oceánico original sin impacto medible en FPS ni frame pacing.
- Grabador de trazas de rendimiento en las herramientas experimentales, con captura temporal o manual, cronología de cámara y partida, y descarga privada en JSON.
- Hasta cinco bots autónomos en los lobbies experimentales. El anfitrión ajusta la cantidad antes de empezar y el servidor ejecuta sus acciones por el motor con el mismo estado y eventos de una partida humana.
- Interfaz táctil de partida adaptada a vertical y horizontal, con gestos y recentrado del tablero, recursos y costes a la vista, tirada sobre los dados y paneles temporales para el comercio y la mano privada.
- **Rediseño visual V3 y sistema de animaciones en cliente**:
  - Nueva distribución **V3** en `BoardScreen`: franja horizontal superior de jugadores, panel interactivo de construcción desde costes (`BuildingCostsPanel`), mano física de cartas de desarrollo con modal ampliado (`DevCardsPanel`) e historial desplegable flotante (`ActionLogDrawer`).
  - Iconografía ilustrada original estilo clásico (`GameIcons`) y carteles `3:1` limpios sin icono de brújula en `PortAsset`.
  - Corrección de sincronización visual del ladrón con `gameView.board.robberHexId` y preservación del zoom/scroll del tablero.
  - Sistema independiente de animaciones en `@catan/web` (`useAnimationManager`, `DiceAnimation`, `TileHighlight`, `ResourceFlightAnimation`, `CounterAnimation`, `CardDrawAnimation`, `AnimationManager`): dados rodantes con síntesis acústica multi-golpe, brillo de losetas productoras, vuelo en curva Bézier con puente SVG→HTML (`getScreenCTM`) hacia inventario local y rivales (1 por poblado, 2 escalonados por ciudad), colocación 2.5D animada, robo de carta, desplazamiento del ladrón, indicadores `+PV` y menú **Ajustes** (`Completas` / `Reducidas` / `Desactivadas` + sonido).
- **Hito 0 — Inicialización del proyecto**:
  - Monorepo `pnpm workspaces` con TypeScript en modo estricto (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
  - Documentación obligatoria: `AGENTS.md`, `README.md`, `docs/REQUIREMENTS.md`, `docs/ARCHITECTURE.md`, `docs/GAME_RULES.md`, `docs/PROTOCOL.md`, `docs/ROADMAP.md`, `docs/TESTING.md` y `docs/adr/0001`–`0003`.
  - Paquetes compartidos `@catan/geometry` (coordenadas axiales e IDs canónicos), `@catan/protocol` (esquemas Zod) y `@catan/engine` (PRNG determinista Mulberry32 e interfaz base `GameModule`).
  - Aplicaciones `@catan/worker` (Cloudflare Worker + Durable Object `GameRoom` con SQLite + Static Assets) y `@catan/web` (React 19 + Vite + Zustand).
  - Tooling completo: ESLint 9, Vitest, Playwright y pipeline CI en `.github/workflows/ci.yml`.
- **Hito 1 — Pantalla principal y creación de salas**:
  - Esquemas Zod para salas, nombres de jugador, códigos no ambiguos de 6 caracteres, sesiones y errores tipados en `@catan/protocol`.
  - Endpoints autoritativos `POST /api/rooms`, `GET /api/rooms/:code`, `POST /api/rooms/:code/join` y `GET /api/rooms/:code/session` respaldados por SQLite y expiración con Alarms en `GameRoom`.
  - Identidad visual original (**Hexia**), pantalla principal, acceso por código y por enlace directo `/room/:code`, copia de código/enlace y recuperación de sesión tras recargar.
  - Pruebas unitarias (16/16) y pruebas E2E multijugador con Playwright en contextos independientes.
- **Hito 2 — Lobby multijugador completo**:
  - Contratos Zod en `@catan/protocol` para 6 colores accesibles, configuración de lobby (`LobbyConfig`) y mensajes WebSocket cliente/servidor.
  - WebSocket Hibernation API (`GET /ws/rooms/:code`, auto-respuesta `ping`/`pong`, autenticación `HELLO`, difusión `ROOM_SNAPSHOT`) en `GameRoom` con soporte para hasta 6 jugadores.
  - Selector de 6 colores únicos con formas geométricas accesibles, botón «Marcar como listo», presencia en línea/desconectado, panel de configuración del anfitrión (incluyendo variantes de 5–6 jugadores y expansiones futuras deshabilitadas), expulsión, transferencia de anfitrión, salida voluntaria y reconexión automática con respaldo en `localStorage`.
  - Pruebas unitarias en `lobby.test.ts` y `lobby-rules.test.ts`, más pruebas E2E Playwright con 6 contextos independientes (y 7.º contexto para sala llena).
- **Hito 3 — Primer despliegue público gratuito**:
  - Configuración de producción en `apps/worker/wrangler.jsonc` (`workers_dev`, `observability`, `APP_ENV`, `LOBBY_TTL_MINUTES`), logs JSON estructurados, manejo global de errores, cabecera `Cache-Control: no-store` en `/api/*` y utilidades de expiración con pruebas unitarias.
  - Scripts `pnpm run deploy` / `pnpm cf:deploy`, `pnpm cf:login`, `pnpm cf:whoami` y `pnpm cf:logs`.
  - Guía completa de despliegue gratuito en Cloudflare Workers + Durable Objects en `README.md`.
  - Despliegue real verificado en `https://hexia-catan.juannicolasmiro.workers.dev` (HTTPS + Static Assets + SQLite Durable Objects + WebSocket WSS + hibernación).
- **Hito 4 — Motor geométrico y tablero interactivo**:
  - Grafo de topología hexagonal canónica (`buildBoardTopology`, `getPerimeterSeaCoords`, parsers de `HexId`/`VertexId`/`EdgeId`) en `@catan/geometry`, con verificación de fórmula de Euler en tableros 3–4p (19/54/72), 5–6p (30/80/109) y mapas multi-isla.
  - Generador determinista de tableros `generateBoard` en `@catan/engine` (modos `fixed`, `classic_random` y `balanced_random` sin 6/8 adyacentes, puertos costeros y anillo marítimo).
  - Contratos `BoardStateSchema`, `LOBBY_START_GAME` y `LOBBY_RETURN_TO_LOBBY` en `@catan/protocol`, generación y persistencia autoritativa en `GameRoom`.
  - Renderizador SVG interactivo `HexBoard` por 6 capas independientes (`ocean`, `terrain`, `ports`, `tokens`, `edges`, `vertices`), ilustraciones vectoriales originales, zoom/pan e inspector geométrico en `BoardScreen`.
  - Pruebas unitarias (32/32) y E2E Playwright sincronizadas para tableros de 3–4 y 5–6 jugadores (5/5).
- **Hito 5 — Estado de partida y colocación inicial**:
  - Modelo `GameState` y `PlayerView` en `@catan/engine` con máquina de estados de colocación inicial (`SETUP_FORWARD` → `SETUP_REVERSE` → `PRE_ROLL`), regla de distancia, conectividad de camino, entrega de recursos iniciales desde el banco y privacidad estricta de manos ajenas.
  - Esquemas Zod `GameActionSchema`, `PlayerViewSchema`, `GAME_ACTION` y `ACTION_REJECTED` en `@catan/protocol`.
  - Ejecución autoritativa de `GAME_ACTION`, registro idempotente `action_log` en SQLite y difusión personalizada por jugador en `GameRoom`.
  - Nuevo asset SVG ilustrado de puerto (`PortAsset`) conectando ambos vértices costeros con pasarelas de madera, velero mercante y placa de recurso/ratio, más piezas 2.5D (`SettlementPiece25D`, `RoadPiece25D`), resaltado de posiciones legales, previsualizaciones, banner de turno, mano privada e historial de acciones.
  - Pruebas unitarias (37/37) y E2E Playwright con 3 navegadores independientes completando toda la fase inicial (6/6).
- **Hitos 6 y 7 — Turnos, dados, economía y construcción**:
  - Gestión completa de turnos (`PRE_ROLL` → `MAIN` → siguiente jugador) y tiradas autoritativas `ROLL_DICE` / `END_TURN` en `@catan/engine` (100 % puro) con inyección RNG del servidor (`rollCryptoDicePair` en `GameRoom` sin sesgo módulo).
  - Producción de recursos por poblados (`1`) y ciudades (`2`) excluyendo la loseta del ladrón, con cumplimiento estricto de la regla oficial de escasez del banco (bloqueo con ≥2 afectados o entrega parcial si solo afecta a 1 jugador), conservación del suministro, historial de tiradas y registro `lastProduction`.
  - Reglas de construcción ordinaria en `MAIN` (`BUILD_ROAD`, `BUILD_SETTLEMENT`, `BUILD_CITY`): costes oficiales (`BUILDING_COSTS`), límites de piezas (`15/5/4`, devolviendo poblado al ampliar a ciudad), bloqueo de red de carreteras por poblados rivales, regla de distancia y transición automática a `FINISHED` / `winnerPlayerId` al alcanzar `victoryPointsToWin`.
  - Esquemas Zod actualizados en `@catan/protocol` (`DiceRollRecordSchema`, `ProductionRecordSchema`, `CanAffordSummarySchema`, nuevas acciones y eventos).
  - Interfaz completa en `@catan/web`: controles **Tirar dados** y **Terminar turno**, lectura visual 2d6 e historial, panel **Construcción** interactivo, pieza fortaleza **CityPiece25D**, previsualizaciones 2.5D, resaltado temporal en losetas productoras, tarjetas de recursos con color y resumen del banco, banner de victoria con clasificación y efectos sonoros Web Audio opcionales (`hexia:sound-enabled`).
  - Pruebas unitarias ampliadas en `@catan/engine`, `@catan/protocol` y `@catan/worker`, más prueba E2E Playwright completa en `tests/e2e/hito6-7-gameplay.spec.ts`.
- **Hito 8 — Sistema de comercio**:
  - Ratios marítimos dinámicos en `@catan/engine` (`getPlayerTradeRates`: `4:1` estándar, `3:1` genérico y `2:1` especializado por puertos conectados) e intercambios con el banco (`TRADE_BANK`) conservando el suministro finito.
  - Comercio atómico entre jugadores (`PROPOSE_TRADE`, `ACCEPT_TRADE`, `DECLINE_TRADE`, `CANCEL_TRADE`) validando ambos inventarios en el momento de aceptar, admitiendo respuestas de jugadores fuera de turno y limpiando ofertas caducadas al terminar turno o gastar recursos ofrecidos.
  - Nuevos esquemas Zod en `@catan/protocol` (`TradeRatesSchema`, `TradeOfferSchema`, acciones y eventos de comercio).
  - Nuevo panel `TradePanel` en `@catan/web` con pestañas **Banco / Puertos** y **Jugadores**, tarjeta en vivo para aceptar/rechazar/cancelar ofertas y efecto sonoro de comercio.
  - Pruebas unitarias en `trade.test.ts` y prueba E2E multijugador en `tests/e2e/hito8-trade.spec.ts`.
- **Hitos 9, 10 y 11 — Ladrón, cartas de desarrollo, bonificaciones y victoria reglamentaria**:
  - Ladrón completo en `@catan/engine`: descartes simultáneos a la mitad al sacar `7` con >7 cartas (`DISCARD_RESOURCES`), modo «ladrón amigable» (`friendlyRobber`), desplazamiento a otra loseta (`MOVE_ROBBER`) y robo aleatorio sin sesgo mediante `createCryptoRng` en `GameRoom` (`STEAL_RESOURCE`) sin filtrar qué carta fue robada.
  - Cartas de desarrollo en `@catan/engine`: mazo oficial de 25 cartas barajado y oculto en servidor (`devCardDeck`), compra (`BUY_DEV_CARD`), Caballero (`PLAY_KNIGHT`, utilizable antes o después de tirar), Construcción de Carreteras (`PLAY_ROAD_BUILDING` + `PLACE_FREE_ROAD`), Año de la Abundancia (`PLAY_YEAR_OF_PLENTY`), Monopolio (`PLAY_MONOPOLY`) y cartas de PV ocultas hasta el final de la partida.
  - Bonificaciones y finalización reglamentaria en `@catan/engine`: cálculo exacto por DFS de **Gran Ruta Comercial** (`computeLongestRoadLength` con ciclos, ramificaciones y cortes por poblados rivales), **Gran Ejército** (`>= 3` caballeros con relevo estricto), victoria exclusiva del jugador en turno activo y desglose completo en `PlayerPublicSummary`.
  - Nuevos esquemas Zod en `@catan/protocol` (`DevCardTypeSchema`, `PlayerDevCardSchema`, acciones y campos de `PlayerViewSchema`).
  - Nuevos paneles y visuales en `@catan/web`: `RobberPanel`, `DevCardsPanel`, objetivos de ladrón clicables en `HexBoard`, insignias **Ruta +2** / **Ejército +2**, contadores `(C · R)` y tabla final reglamentaria en `victory-banner`.
  - Pruebas unitarias en `robber.test.ts`, `dev-cards.test.ts` y `awards.test.ts`, más prueba E2E multijugador en `tests/e2e/hito9-11-base-complete.spec.ts`.

