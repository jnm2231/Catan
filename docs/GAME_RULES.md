# Especificación de Reglas y Ediciones de Referencia (`GAME_RULES.md`)

Este documento recoge las ediciones oficiales de referencia sobre las que se implementará progresivamente el motor de reglas.

## 1. Ediciones de referencia

- **Juego base (3–4 jugadores)**: reglamento estándar moderno de Catán (5.ª / 6.ª edición).
- **Mesa ampliada (5–6 jugadores)**. Se conservan los turnos del juego base. La elección entre estos turnos y los emparejados de 2025 queda para una fase posterior.
- **Horizontes (3–6 jugadores)**. Continente es un mapa propio visible desde el inicio. La colocación inicial se limita al continente de 19 o 30 terrenos. El objetivo predeterminado es de 14 PV. Se puede elegir entre 8 y 16 PV tanto en el juego base como en Horizontes.
  - Referencias para la bonificación de la primera modalidad del [reglamento de 2025](https://www.catan.com/sites/default/files/2025-03/CN3083%20CATAN%E2%80%93Seafarers%20Rulebook%202025%20secured%20reduced.pdf#page=4) y su [ampliación de 5–6 jugadores](https://www.catan.com/sites/default/files/2025-03/CN3084%20CATAN%20%E2%80%93%20Seafarers_%205-6%20Player_%20Rulebook.pdf#page=4).
- **Dominios (3–6 jugadores)**: 2.ª colocación inicial como ciudad, dado de eventos, mercancías (papel, tela, moneda), mejoras de ciudad, metrópolis, murallas, caballeros (activación, ascenso, desplazamiento), ataque bárbaro y cartas de progreso.

## 2. Casos límite críticos contemplados en el diseño

- **Escasez del banco**: si una tirada demanda más cartas de un recurso de las disponibles en el banco y afecta a 2 o más jugadores, ningún jugador recibe ese recurso en ese turno; si afecta a un único jugador, recibe las cartas restantes.
- **Descarte con 7**: todos los jugadores que superen el límite de cartas descartan la mitad (redondeando hacia abajo) de forma simultánea mediante `pendingDecisions`.
- **Gran Ruta Comercial**: cálculo en grafos con ramificaciones, ciclos e interrupción por poblados/ciudades rivales (y caballeros o transiciones carretera-barco cuando aplique).
- **Victoria inmediata**: solo puede ganar el jugador en turno activo, revelando cartas de PV ocultas al alcanzar el objetivo.

## 3. Estado actual de implementación

- **Hitos 0–4**: infraestructura de salas, lobby en tiempo real para 6 jugadores, despliegue en Cloudflare Workers Free, topología hexagonal canónica y generación determinista de tableros de 3–4 y 5–6 jugadores.
- **Hito 5**: máquina de estados autoritativa para inicialización de partida (`SETUP_FORWARD` → `SETUP_REVERSE` → `PRE_ROLL`), colocación reglamentaria en ida y vuelta de poblados y caminos, regla de distancia, conectividad de camino al poblado recién colocado, entrega automática de recursos iniciales al colocar el 2.º poblado desde el banco finito, inventarios de piezas y proyección privada `PlayerView`.
- **Hitos 6 y 7**: flujo completo de turno ordinario (`PRE_ROLL` → `MAIN` → siguiente jugador), tiradas autoritativas 2d6 con producción por poblados (`1`) y ciudades (`2`) excluyendo al ladrón y aplicando la regla oficial de escasez del banco, construcción ordinaria (`BUILD_ROAD`, `BUILD_SETTLEMENT`, `BUILD_CITY` con devolución de poblado a la reserva), validación estricta de conectividad, distancia y recursos, y transición automática a `FINISHED` al alcanzar `victoryPointsToWin`.
- **Hito 8**: sistema completo de comercio marítimo (ratios dinámicos `4:1`, `3:1` por puerto genérico y `2:1` por puerto especializado conectado a poblado/ciudad del jugador) y ofertas atómicas entre jugadores (`PROPOSE_TRADE`, `ACCEPT_TRADE`, `DECLINE_TRADE`, `CANCEL_TRADE`) con verificación simultánea de inventario en ambos extremos.
- **Hitos 9, 10 y 11 (Juego base 3–4p completo)**: activación completa del ladrón al sacar `7` con descartes simultáneos (`DISCARD_RESOURCES`), ladrón amigable opcional (`friendlyRobber`) y robo criptográfico (`STEAL_RESOURCE`); mazo barajado en servidor de 25 cartas de desarrollo (`BUY_DEV_CARD`, `PLAY_KNIGHT`, `PLAY_ROAD_BUILDING`, `PLACE_FREE_ROAD`, `PLAY_YEAR_OF_PLENTY`, `PLAY_MONOPOLY`) respetando 1 carta/turno y secreto de PV; cálculo exacto en grafo de Gran Ruta Comercial (incluyendo ciclos y cortes por poblados rivales), Gran Ejército y victoria reglamentaria exclusiva del jugador activo con revelación final de PV ocultos.
- **Hito 12**. Mesa ampliada admite hasta seis plazas con 30 terrenos, 11 puertos y turnos del juego base.

### Hitos 16–19 · Horizontes

- **Continente**. En los modos aleatorios se puede repetir un mapa con la misma semilla, tamaño y ajustes. Por defecto se sortean de dos a cinco islas y la extensión marítima. El modo fijo conserva la distribución para los mismos ajustes. Se mantienen los turnos del juego base en ambos tamaños.
- **Barcos**. Cada jugador tiene 15 y cada uno cuesta una madera y una lana. En la colocación inicial se puede elegir un barco junto al nuevo poblado costero. La costa admite un único camino o barco por arista. Los caminos y barcos se enlazan mediante un edificio propio para la ruta más larga. Un edificio rival interrumpe el recorrido.
- **Movimiento**. Tras tirar, se puede cambiar de posición un barco de extremo abierto una vez por turno. Se excluyen los recién construidos. Se comprueba que la nueva posición esté conectada sin contar el barco retirado. La carta de construcción gratuita admite cualquier combinación de hasta dos caminos o barcos.
- **Pirata**. Tras un siete y los descartes correspondientes, o al jugar un caballero, se elige entre ladrón y pirata. El pirata se mueve a otra casilla marítima o se retira al borde. Impide construir o desplazar barcos en las aristas adyacentes. El robo afecta a un rival con cartas y un barco junto al nuevo destino.
- **Oro**. El ladrón bloquea la mina. Cuando produce, cada poblado da derecho a una carta disponible en el banco y cada ciudad a dos, elegidas de una en una en orden desde el jugador activo. El turno se reanuda al resolver las elecciones o agotarse el banco.
- **Colonización**. Cada jugador gana 2 PV adicionales al construir su primer poblado en cada isla menor. Los conserva al mejorarlo y puede obtenerlos aunque otro jugador ya ocupe la isla.
