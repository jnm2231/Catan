# Especificación de Reglas y Ediciones de Referencia (`GAME_RULES.md`)

Este documento recoge las ediciones oficiales de referencia sobre las que se implementará progresivamente el motor de reglas.

## 1. Ediciones de referencia

- **Juego base (3–4 jugadores)**: reglamento estándar moderno de Catán (5.ª / 6.ª edición).
- **Ampliación 5–6 jugadores**:
  - **Regla moderna predeterminada (6.ª edición, 2025)**: sistema de **Jugadores Emparejados** (*Paired Players*, marcadores Catanian 1 y Catanian 2; Catanian 2 actúa tras Catanian 1 pudiendo construir, comprar y jugar cartas de desarrollo y comerciar con el banco/puertos, pero sin tirar dados ni comerciar con otros jugadores).
  - **Variante clásica opcional (5.ª edición)**: **Fase Especial de Construcción** (*Special Building Phase*) tras cada turno, sin comercio ni juego de cartas recién compradas ni victoria fuera del turno propio.
- **Navegantes (3–6 jugadores)**: losetas marítimas, barcos, movimiento de barcos en extremos abiertos, pirata, ríos de oro, losetas ocultas (niebla) y catálogo de escenarios oficiales.
- **Ciudades y Caballeros (3–6 jugadores)**: 2.ª colocación inicial como ciudad, dado de eventos, mercancías (papel, tela, moneda), mejoras de ciudad, metrópolis, murallas, caballeros (activación, ascenso, desplazamiento), ataque bárbaro y cartas de progreso.

## 2. Casos límite críticos contemplados en el diseño

- **Escasez del banco**: si una tirada demanda más cartas de un recurso de las disponibles en el banco y afecta a 2 o más jugadores, ningún jugador recibe ese recurso en ese turno; si afecta a un único jugador, recibe las cartas restantes.
- **Descarte con 7**: todos los jugadores que superen el límite de cartas descartan la mitad (redondeando hacia abajo) de forma simultánea mediante `pendingDecisions`.
- **Gran Ruta Comercial**: cálculo en grafos con ramificaciones, ciclos e interrupción por poblados/ciudades rivales (y caballeros o transiciones carretera-barco cuando aplique).
- **Victoria inmediata**: solo puede ganar el jugador en turno activo (o Catanian 2 durante su subturno emparejado en 5–6p moderno), revelando cartas de PV ocultas al alcanzar el objetivo.

## 3. Estado actual de implementación

- **Hitos 0–4**: infraestructura de salas, lobby en tiempo real para 6 jugadores, despliegue en Cloudflare Workers Free, topología hexagonal canónica y generación determinista de tableros de 3–4 y 5–6 jugadores.
- **Hito 5**: máquina de estados autoritativa para inicialización de partida (`SETUP_FORWARD` → `SETUP_REVERSE` → `PRE_ROLL`), colocación reglamentaria en ida y vuelta de poblados y caminos, regla de distancia, conectividad de camino al poblado recién colocado, entrega automática de recursos iniciales al colocar el 2.º poblado desde el banco finito, inventarios de piezas y proyección privada `PlayerView`.
- **Hitos 6 y 7**: flujo completo de turno ordinario (`PRE_ROLL` → `MAIN` → siguiente jugador), tiradas autoritativas 2d6 con producción por poblados (`1`) y ciudades (`2`) excluyendo al ladrón y aplicando la regla oficial de escasez del banco, construcción ordinaria (`BUILD_ROAD`, `BUILD_SETTLEMENT`, `BUILD_CITY` con devolución de poblado a la reserva), validación estricta de conectividad, distancia y recursos, y transición automática a `FINISHED` al alcanzar `victoryPointsToWin`.
- **Hito 8**: sistema completo de comercio marítimo (ratios dinámicos `4:1`, `3:1` por puerto genérico y `2:1` por puerto especializado conectado a poblado/ciudad del jugador) y ofertas atómicas entre jugadores (`PROPOSE_TRADE`, `ACCEPT_TRADE`, `DECLINE_TRADE`, `CANCEL_TRADE`) con verificación simultánea de inventario en ambos extremos.
- **Hitos 9, 10 y 11 (Juego base 3–4p completo)**: activación completa del ladrón al sacar `7` con descartes simultáneos (`DISCARD_RESOURCES`), ladrón amigable opcional (`friendlyRobber`) y robo criptográfico (`STEAL_RESOURCE`); mazo barajado en servidor de 25 cartas de desarrollo (`BUY_DEV_CARD`, `PLAY_KNIGHT`, `PLAY_ROAD_BUILDING`, `PLACE_FREE_ROAD`, `PLAY_YEAR_OF_PLENTY`, `PLAY_MONOPOLY`) respetando 1 carta/turno y secreto de PV; cálculo exacto en grafo de Gran Ruta Comercial (incluyendo ciclos y cortes por poblados rivales), Gran Ejército y victoria reglamentaria exclusiva del jugador activo con revelación final de PV ocultos. Las variantes de 5–6 jugadores y las expansiones llegarán a partir del Hito 12.
