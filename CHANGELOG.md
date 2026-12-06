# Changelog

Todos los cambios relevantes del proyecto se documentan en este archivo siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [Semantic Versioning](https://semver.org/lang/es/).

## [Unreleased]

### Added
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

