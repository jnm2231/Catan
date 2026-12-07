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

## 3. Protocolo WebSocket del Lobby (implementado en Hito 2)

Endpoint: `GET /ws/rooms/:code` (requiere cabecera `Upgrade: websocket`). Gestionado por la **WebSocket Hibernation API** de `GameRoom`.

### Latidos (*heartbeat*) sin despertar al Durable Object
- El cliente envía texto plano `"ping"` cada 25 s; Cloudflare responde automáticamente `"pong"` mediante `setWebSocketAutoResponse`.

### Autenticación inicial
1. Al abrir el socket, el cliente debe enviar `HELLO`:
   - `{ type: "HELLO", protocolVersion: 1, sessionToken: string }`
2. El servidor valida el hash SHA-256 del token contra SQLite:
   - Si es válido, cierra cualquier conexión previa abierta del mismo jugador (`4002`), responde `WELCOME` al cliente y difunde `ROOM_SNAPSHOT` al resto de conectados.
   - Si falla, envía `ERROR` fatal y cierra con `4001`.

### Mensajes Cliente → Servidor (validados con `ClientWsMessageSchema`)
- `LOBBY_SELECT_COLOR`: `{ type: "LOBBY_SELECT_COLOR", color }` (rechaza con `COLOR_TAKEN` si ya está ocupado).
- `LOBBY_TOGGLE_READY`: `{ type: "LOBBY_TOGGLE_READY", ready: boolean }`.
- `LOBBY_UPDATE_CONFIG`: `{ type: "LOBBY_UPDATE_CONFIG", config: LobbyConfigPatch }` (solo anfitrión; rechaza `UNAUTHORIZED` o `INVALID_CONFIG` si `maxPlayers < jugadoresActuales` o si se solicita una expansión no implementada).
- `LOBBY_KICK_PLAYER`: `{ type: "LOBBY_KICK_PLAYER", targetPlayerId }` (solo anfitrión; envía `KICKED` al expulsado y cierra con `4003`).
- `LOBBY_TRANSFER_HOST`: `{ type: "LOBBY_TRANSFER_HOST", targetPlayerId }` (solo anfitrión).
- `LOBBY_START_GAME`: `{ type: "LOBBY_START_GAME" }` (solo anfitrión en `LOBBY`; genera `BoardState` determinista en el servidor según capacidad y configuración, pasa a `PLAYING` y difunde `ROOM_SNAPSHOT`).
- `LOBBY_RETURN_TO_LOBBY`: `{ type: "LOBBY_RETURN_TO_LOBBY" }` (solo anfitrión; vuelve a `LOBBY` y limpia `board` y `gameState`).
- `GAME_ACTION`: `{ type: "GAME_ACTION", actionId, expectedRevision, action }` con acciones `PLACE_INITIAL_SETTLEMENT`, `PLACE_INITIAL_ROAD`, `ROLL_DICE`, `END_TURN`, `BUILD_ROAD`, `BUILD_SETTLEMENT`, `BUILD_CITY`, `TRADE_BANK`, `PROPOSE_TRADE`, `ACCEPT_TRADE`, `DECLINE_TRADE`, `CANCEL_TRADE`, `DISCARD_RESOURCES`, `MOVE_ROBBER`, `STEAL_RESOURCE`, `BUY_DEV_CARD`, `PLAY_KNIGHT`, `PLAY_ROAD_BUILDING`, `PLACE_FREE_ROAD`, `PLAY_YEAR_OF_PLENTY` y `PLAY_MONOPOLY`. El servidor verifica idempotencia por `actionId` en `action_log`, genera tiradas y robos criptográficos sin sesgo en servidor, proyecta `PlayerView` sin filtrar mazos ni cartas de PV secretas de otros jugadores y permite respuestas de comercio y descartes simultáneos fuera de turno.
- `LOBBY_LEAVE`: `{ type: "LOBBY_LEAVE" }` (salida voluntaria; si era anfitrión transfiere el rol al siguiente jugador conectado/sentado, o elimina la sala si queda vacía).

### Mensajes Servidor → Cliente (`ServerWsMessageSchema`)
- `WELCOME`: `{ type: "WELCOME", playerId, roomCode, revision, room, gameView }` (`gameView` es `PlayerView | null`, proyectado individualmente para ocultar manos privadas ajenas).
- `ROOM_SNAPSHOT`: `{ type: "ROOM_SNAPSHOT", revision, room, gameView }` (`gameView` personalizado por cada socket conectado).
- `ACTION_REJECTED`: `{ type: "ACTION_REJECTED", actionId, code, message, currentRevision }` (enviado únicamente al jugador cuya acción fue rechazada).
- `KICKED`: `{ type: "KICKED", reason }`
- `ERROR`: `{ type: "ERROR", code, message, fatal }`

### Códigos de cierre WebSocket
- `4000`: salida normal o sala caducada.
- `4001`: sesión inválida o versión de protocolo incompatible.
- `4002`: conexión reemplazada por otra pestaña del mismo jugador.
- `4003`: jugador expulsado por el anfitrión.

## 4. Próximas ampliaciones del protocolo

En los hitos siguientes se ampliará el protocolo para soportar turnos emparejados/fase especial de 5–6 jugadores, *rate limiting* y chat de sala.
