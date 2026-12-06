# Protocolo de Comunicación (`PROTOCOL.md`)

Versión actual del protocolo: `1` (`PROTOCOL_VERSION = 1`), validado íntegramente con **Zod** en `@catan/protocol`.

## 1. Endpoints HTTP implementados (Hito 0 y Hito 1)

### `GET /api/health`
Comprueba disponibilidad del Worker.
- **Respuesta `200`**: `{ status: "ok", service: "hexia-worker", protocolVersion: 1, timestamp: string }`

### `POST /api/rooms`
Crea una nueva sala en un Durable Object libre y registra al anfitrión.
- **Petición**: `{ playerName: string (2..24), maxPlayers?: number (3..6, default 4) }`
- **Respuesta `201`**: `{ room: RoomInfo, session: { playerId, sessionToken, playerName, isHost: true } }`
- **Errores**: `400 INVALID_REQUEST` / `INVALID_PLAYER_NAME`, `500 INTERNAL_ERROR`.

### `GET /api/rooms/:code`
Consulta la información pública de una sala existente (sin exponer tokens de sesión).
- **Respuesta `200`**: `RoomInfo`
- **Errores**: `400 INVALID_ROOM_CODE`, `404 ROOM_NOT_FOUND`.

### `POST /api/rooms/:code/join`
Une a un nuevo jugador a una sala existente y emite su token de sesión privado.
- **Petición**: `{ playerName: string (2..24) }`
- **Respuesta `201`**: `{ room: RoomInfo, session: { playerId, sessionToken, playerName, isHost: false } }`
- **Errores**: `400 INVALID_ROOM_CODE` / `INVALID_PLAYER_NAME`, `404 ROOM_NOT_FOUND`, `409 ROOM_FULL` / `DUPLICATE_PLAYER_NAME`.

### `GET /api/rooms/:code/session`
Valida una sesión almacenada para recuperar la sala tras recargar el navegador.
- **Cabecera**: `X-Session-Token: <token>`
- **Respuesta `200`**: `{ room: RoomInfo, session: { playerId, playerName, isHost } }`
- **Errores**: `400 INVALID_ROOM_CODE`, `401 INVALID_SESSION`, `404 ROOM_NOT_FOUND`.

## 2. Reglas de identificadores y errores

- **Código de sala**: 6 caracteres del alfabeto no ambiguo `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (sin `0`, `O`, `1`, `I`). Se normaliza a mayúsculas eliminando espacios y guiones.
- **Formato de error**: `{ error: { code: ApiErrorCode, message: string } }`.
- **Seguridad**: los `sessionToken` no se incluyen en la URL; se almacenan en el servidor únicamente como hash SHA-256.

## 3. Protocolo WebSocket planificado (Hito 2+)

A partir del Hito 2 se habilitará `GET /ws/rooms/:code` con WebSocket Hibernation API:
- Autenticación inicial mediante mensaje `HELLO` (`protocolVersion`, `sessionToken`, `lastSeenRevision`).
- Mensajes de lobby (`LOBBY_UPDATE_CONFIG`, `LOBBY_SELECT_COLOR`, `LOBBY_TOGGLE_READY`, `LOBBY_KICK_PLAYER`, `LOBBY_LEAVE`, `LOBBY_START_GAME`).
- Mensajes de partida (Hito 4+): `GAME_ACTION` con `actionId` idempotente y `expectedRevision`, respondido con `STATE_SNAPSHOT` personalizado (`PlayerView`) o `ACTION_REJECTED`.
