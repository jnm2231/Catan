# Hexia Astra · Transformación del juego base

12 de diciembre de 2026 · Base `origin/experimental` en `6359cb09c9a72782a3ee1b9a643260cb1826779c` · Rama local `experimental-astra`

Se actualizó el remoto con `git fetch origin` y se creó la rama sin seguimiento de la experimental. El árbol de partida estaba limpio. Las capturas, mediciones brutas y pruebas exploratorias se conservaron fuera del repositorio. Los hitos 12 a 15 siguen abiertos.

## Criterios de aceptación de Astra

El propietario eligió [Costa Serena con el mar de Atlas de marea](hexia-astra-costas.md) y dio la orden de empezar. Astra es una intervención transversal sobre el juego existente. Se conservan las reglas, el aislamiento por sala y la separación de preview y producción. Quedan fuera las expansiones, los nuevos modos, un chat nuevo, la mejora estratégica de la IA y el despliegue.

| Orden | Objetivo | Cómo se comprueba |
|---|---|---|
| 1 | Proteger la partida antes de cambiar su presentación | Mazo con entropía privada, proyecciones individuales, reintentos, concurrencia, salida y reentrada desde clientes independientes. |
| 2 | Dar tiempo a leer una jugada | Alarma basada en el acontecimiento, velocidad elegible, respuesta humana inmediata y trazas de una vuelta con bots. La presentación puede interrumpirse al reconectar. |
| 3 | Traducir las láminas a SVG y CSS | Mar petróleo, papel marfil, miel, serif de sistema y masas planas. Torre central, rutas continuas, seis paisajes, signos legibles por forma y Piedra en todos los flujos. |
| 4 | Hacer visible lo importante en cada pantalla | Entrada, invitación, sala, mesa, historial, intercambios, cartas y cierre. Inspección en escritorio, tableta y teléfono, incluyendo giro, pantallas bajas, teclado y movimiento reducido. |
| 5 | Verificar integridad y estabilidad | Tipos estrictos, análisis estático, pruebas de reglas, Worker local en ambos entornos, sincronización entre navegadores y partida completa en preview. |
| 6 | Perfilar, iterar y documentar | Repetir la línea base con CPU y red limitadas. Buscar 16,67 ms por cuadro a 60 Hz en equipos capaces y menos de 300 kB gzip. Contrastar colas de latencia, memoria, tráfico, ocupación del mapa y tamaño táctil. Distinguir resultados de objetivos. |

Cada paso se valida en su ámbito antes de consolidarlo. La revisión de capturas, la comprobación funcional y la medición se repiten sobre el conjunto después de integrar las piezas.

## Auditoría inicial

Los apartados de diagnóstico y línea base reflejan el estado de `6359cb0`, anterior al cambio de arte y de arquitectura.

## Lectura ejecutiva

La alfa ya sostiene una mesa compartida y una economía completa para el juego base. El gesto de zoom es económico en las muestras locales. Los obstáculos más visibles aparecen al interpretar la partida, elegir una intersección en un teléfono y recuperar el contexto después de una acción ajena. Dos hallazgos afectan directamente a la confianza en el juego, la continuidad al abandonar y la confidencialidad del mazo humano.

### Hallazgos por impacto

| Impacto | Evidencia y consecuencia | Criterio observable para una futura comprobación |
|---|---|---|
| Crítico · salida voluntaria | **Reproducido en local, configuración de producción.** Dos contextos, orden fijo, comienza el anfitrión y pulsa Salir durante la colocación. A los 2 s hay 1 miembro, 2 jugadores en partida, revisiones 5 y 4 respectivamente, turno del ausente y 0 vértices legales para quien queda. Se puede volver al lobby perdiendo el progreso. | La mesa puede continuar o cerrar explícitamente la partida sin esperar una acción de una identidad eliminada. Probar también en descarte simultáneo. |
| Crítico · información futura | **Inspección de código.** En mesas humanas la aleatoriedad del mazo depende de la semilla pública del tablero. Omitir el array de cartas en la proyección resulta insuficiente para mantener su orden en secreto. Las mesas con bots sí separan ambas fuentes. | Dos mesas con el mismo mapa deben usar entropía privada independiente para el mazo. Verificar proyecciones y persistencia sin exponer orden ni semilla privada. |
| Alto · llegada de revisiones | **Medido y leído.** Llegan ofertas y finales de turno durante la propia tirada. En escritorio se observaron tres ofertas a los 457, 452 y 456 ms de sendas tiradas. El historial se monta oculto. | Identificar actor, tirada, producción, intercambio y relevo incluso con movimiento reducido y tras reconectar. |
| Alto · precisión táctil | **Medido.** En 390 × 844 el primer vértice legal tiene 9,5 px CSS de diámetro geométrico y pulsarlo coloca inmediatamente. El texto SVG del primer número tiene 6 px de alto. | Distinguir y elegir una intersección sin acertar a un punto minúsculo ni confundirla con la arista vecina. Verificar con dedos reales. |
| Alto · configuración | **Inspección de código.** El temporizador y la edición para 5–6 se seleccionan y persisten, pero no gobiernan los turnos. Las expansiones futuras aparecen deshabilitadas. Listo es informativo y el mínimo de inicio solo se impone con bots. | La sala solo promete funciones disponibles. No confundir soporte geométrico de seis plazas con reglas ampliadas completas. |
| Alto · acciones desfasadas | **Inspección de código.** El protocolo exige `expectedRevision`, el cliente la envía y el despachador omite pasarla al manejador. El motor revalida la legalidad actual. El almacén reemplaza ambas vistas al recibir una instantánea, sin comparar revisiones. | Distinguir reintentos, operaciones dependientes de una vista antigua y decisiones simultáneas válidas. No se demostró corrupción de estado. |
| Medio · salida y reinicio | Los botones Salir y Volver al lobby se ejecutan sin confirmación. El segundo borra el estado y el registro en una transacción. | El efecto de abandonar y el de reiniciar para todos deben ser inequívocos antes del clic definitivo. |

**Trazabilidad.** En [GameRoom](../apps/worker/src/durable-objects/game-room.ts) ver `handleWsLeave`, `handleWsReturnToLobby`, `handleWsStartGame`, `webSocketMessage`, `handleWsGameAction` y `applyAndStoreGameAction`. La interfaz borra la sesión en [useRoomStore](../apps/web/src/store/useRoomStore.ts). Contrastar [contrato WS](../packages/protocol/src/lobby.ts), [tablero público](../packages/protocol/src/board.ts), [creación y proyección](../packages/engine/src/game/setup.ts), [mazo](../packages/engine/src/game/dev-cards.ts) y [configuración](../apps/web/src/components/LobbyConfigPanel.tsx).

## Qué sostiene la partida

```mermaid
flowchart LR
  A[React · Zustand] -->|HTTP y WS · Zod| B[Worker]
  B -->|Código normalizado| C[GameRoom por sala]
  C -->|Intención y RNG| D[Motor y geometría]
  D -->|Estado legal| C
  C -->|Transacción| E[(SQLite)]
  C -->|Vista individual| A
  F[Alarma de preview] -->|Una decisión| C
  A --> G[SVG · HUD · animación local]
```

- **Núcleo.** La topología axial y los identificadores canónicos separan pantalla y reglas. Se verificaron las fronteras de importación y la inyección de aleatoriedad en los paquetes puros. La construcción, el comercio, las cartas, el ladrón y los premios tienen módulos propios. El cálculo de ruta usa búsqueda en profundidad con aristas visitadas. Los tests cubren ciclos, cortes, escasez, turnos y victoria. La preparación, el despacho, la migración y la vista individual se concentran en [setup.ts](../packages/engine/src/game/setup.ts).
- **Servidor.** [El Worker](../apps/worker/src/index.ts) dirige cada código a su objeto. La sesión se autentica con HELLO y hash del token, el socket admite hibernación y ping automático. SQLite conserva metadatos, participantes, estado completo e identificadores de acción. La escritura de estado y acción es atómica. Un identificador repetido devuelve la vista vigente. Se usan dados y robo autorizados en servidor. La caducidad predeterminada es 120 min y los bots no la amplían.
- **Privacidad.** El visor recibe sus cartas y recuentos ajenos. El tipo robado se limita a las partes. Los textos de eventos son comunes, incluido el desglose de recursos descartados en [robber.ts](../packages/engine/src/game/robber.ts). Conviene explicitar qué información es pública para evitar inferencias por texto, banco o animaciones. La política de bots recibe su propia observación sin textos ni semilla de mapa.
- **Conexión.** [LobbySocketClient](../apps/web/src/lib/lobby-socket.ts) reintenta con espera creciente, de 500 ms a 8 s más variación, y envía ping cada 25 s. Marca conectado al abrir antes de WELCOME y descarta pong sin un plazo de respuesta explícito. La recarga con sesión funciona en las pruebas. No se midieron cortes largos, pestañas suspendidas ni pérdidas intermitentes. La sesión en almacenamiento local depende del acceso a ese almacenamiento. Ciertas lecturas y escrituras quedan fuera de manejo de excepciones.
- **Escala.** Por cada difusión se proyecta una vista por conexión. Cada proyección vuelve a normalizar, construir topología y calcular rutas por jugador. El registro SQLite crece durante la partida. La vista limita el historial a 80 eventos y 20 tiradas. No se encontró un límite de frecuencia propio en el despachador. El coste real por sala en Cloudflare y la concurrencia entre muchas salas quedan sin medir.
- **Extensibilidad.** [GameModule](../packages/engine/src/core/types.ts) contiene metadatos. Los registros compilados y plugins descritos en [arquitectura](ARCHITECTURE.md) no aparecen operativos como `CompiledRuleSet` y `ClientModulePlugin`. Zod se usa en HTTP y WS, pero las variables del Worker, los datos persistidos y algunos puentes entre dominios recurren a conversión manual o aserciones. El catálogo del protocolo admite el módulo base. No se ha añadido contenido.
- **Distribución.** Se conserva [Wrangler](../apps/worker/wrangler.jsonc) con activos estáticos, migración SQLite y configuración de producción separada. Herramientas y hasta cuatro bots están condicionados a preview. Las pruebas verifican también el rechazo con configuración local de producción. No se interactuó con el despliegue público.

## Experiencia y arte de partida

**Entrada.** En escritorio el nombre ocupa todo el ancho encima de dos formularios. En 390 × 844 el documento de inicio mide 943 px y la acción de entrada por código queda bajo el pliegue. En la sala de cuatro con tres bots el borde inferior de Iniciar está en y ≈ 2496 de 2586 px. En 1366 × 768 queda en y ≈ 1107. Capacidad, reglas, preparación e invitación compiten visualmente. El indicador de versión del servidor recibe más espacio del que necesita la decisión de entrar.

**Mesa.** La estructura de jugadores a la izquierda, turno a la derecha y mano inferior permite mantener el mapa en el centro. El panel de desarrollo reserva espacio incluso vacío. En vertical la fila horizontal corta parte de los rivales y queda espacio de mar por encima y debajo de la tierra. En 844 × 390 los laterales y el pie vuelven a estrecharla. En 800 × 260 el comercio usa desplazamiento interno con cabecera y confirmación visibles, y ofrece poco contexto simultáneo de lo entregado y recibido. En singular se observa «1 cartas».

**Recursos visuales.** [TerrainArt](../apps/web/src/components/board/TerrainArt.tsx) reutiliza motivos pequeños centrados que los números tapan parcialmente. Los terrenos se reconocen sobre todo por color. [PieceArt](../apps/web/src/components/board/PieceArt.tsx), [PortAsset](../apps/web/src/components/board/PortAsset.tsx) e [iconos](../apps/web/src/components/icons/GameIcons.tsx) tienen más detalle relativo que el paisaje. Las formas asociadas al color de asiento y los puntos de probabilidad ayudan a leer y merece la pena conservarlos. No se ha certificado la procedencia histórica de todos los dibujos.

**Interacción.** [HexBoard](../apps/web/src/components/board/HexBoard.tsx) conserva capas estáticas por clave, cámara en referencias y actualización agrupada con rAF. En móvil ajusta un encuadre de escritorio dentro del espacio libre. El SVG se anuncia como imagen y sus intersecciones dependen de puntero, sin recorrido equivalente por teclado visible en el componente. Existen recentrado, zoom, doble toque protegido en el turno móvil, ajustes de movimiento, sonido y pantalla completa según soporte. El zoom y la rotación pasan la prueba táctil emulada.

**Ritmo.** [La alarma](../apps/worker/src/bots/bot-scheduler.ts) separa pasos 450 ms y espera hasta 6 s por una oferta de bot pendiente de respuesta humana. En la muestra de escritorio, la mediana de 12 intervalos de colocación fue 456 ms. [Las duraciones completas](../apps/web/src/lib/animation-prefs.ts) suman 740 ms de dados, 620 ms de pausa y 820 ms de vuelo para la primera unidad, unos 2180 ms antes de considerar escalonamientos. [El gestor](../apps/web/src/animations/useAnimationManager.ts) procesa diferencias de revisión, reinicia deltas pendientes y mantiene temporizadores individuales. La revisión siguiente puede adelantarse al impacto. Los identificadores de temporizadores se acumulan hasta una limpieza. Esto merece seguimiento y no demuestra una fuga. [BoardScreen](../apps/web/src/components/BoardScreen.tsx) pasa `visuallyHidden` al historial. No hay un chat operativo en la implementación revisada.

## Línea base local

Windows, AMD Ryzen 7 9700X, Node 24.16.0, pnpm 10.34.9, Chromium headless 159.0.8154.6 mediante Playwright. Cliente de Vite compilado, Wrangler local en preview y SQLite aislado. DPR 1, movimiento completo, mapa fijo, primera jugadora humana, tres bots, orden fijo. Se conservaron los dados del servidor. El teléfono es una emulación de viewport y tacto. En la tercera columna CDP limita CPU ×4, latencia configurada de 120 ms, descarga de 1,6 Mbit/s y subida de 0,75 Mbit/s. Son parámetros del emulador, sin garantía de latencia equivalente en WS.

| Medida | 1366 × 768 | 390 × 844 | 390 × 844 limitada |
|---|---:|---:|---:|
| Primer contenido visible, mediana de 3 cargas sin caché | 44 ms | 56 ms | 1108 ms |
| Rango de esas cargas | 36–80 ms | 52–92 ms | 1088–1336 ms |
| Zoom, intervalos y frecuencia media de rAF | 543 · 60,0 Hz | 543 · 60,0 Hz | 543 · 60,0 Hz |
| Zoom, p95 / p99 / máximo | 16,7 / 16,8 / 16,8 ms | 16,7 / 16,8 / 16,8 ms | 16,7 / 16,8 / 16,8 ms |
| Tiempo mediano en tareas del hilo principal por barrido | 300 ms | 282 ms | 1180 ms |
| Colocación en vivo, intervalos y frecuencia media | 313 · 59,8 Hz | 307 · 60,0 Hz | 323 · 60,0 Hz |
| Colocación, p95 / máximo | 16,8 / 33,4 ms | 16,8 / 16,8 ms | 16,7 / 16,8 ms |
| Banco, clic sintético a segundo rAF, mediana / máximo de 8 | 33 / 41 ms | 11 / 29 ms | 24 / 54 ms |
| Heap JS antes / después del zoom, MB decimales | 7,85 / 7,79 | 8,20 / 7,97 | 8,04 / 7,91 |
| Nodos del documento / descendientes del SVG | 1607 / 1133 | 1611 / 1133 | 1611 / 1133 |
| Tierra / primer objetivo de vértice, px CSS | 483 / 25,2 | 182 / 9,5 | 182 / 9,5 |

**Cómo repetir.** Tras la colocación, esperar 2,6 s en PRE_ROLL. Lanzar tres barridos de 3 s, un evento wheel sintético centrado en el SVG por rAF, delta de ±100 alternando el sentido por bloques de seis, recentrar con doble clic y dejar 300 ms entre barridos. Verificar el cambio de transformación. Recoger diferencias entre marcas rAF, percentiles por rango superior, `Performance.getMetrics` y `PerformanceObserver` para tareas largas. Para el banco, tras tirar y resolver el ladrón si procede, esperar 3 s y abrir/cerrar ocho veces con 160 ms de pausa. En otra sala por perfil medir desde la primera colocación humana hasta siete poblados en el servidor. No hubo tareas de 50 ms o más notificadas en las ventanas de zoom y colocación. Hubo un intervalo de 33,4 ms en la colocación de escritorio.

**Interpretación.** Las muestras breves demuestran cadencia de callbacks. No certifican imágenes presentadas en pantalla, INP, latencia táctil, estabilidad térmica, GPU, autonomía ni ausencia de fugas. El clic a doble rAF depende del momento dentro del fotograma. No se forzó la recolección de basura. Se observa menos margen de CPU con limitación y un impacto claro de red en carga. No hay evidencia suficiente para justificar sustituir el SVG.

**Peso y tráfico.** Vite informa 448,57 kB de JS, 75,18 kB de CSS y 0,46 kB de HTML. Con gzip estimado por Vite son 131,67 + 14,77 + 0,31 = **146,75 kB**. En la primera rotación de escritorio se registraron 31 mensajes con vista, de 14 068 a 23 480 bytes UTF-8 antes de compresión, mediana 18 960. En los 31, el tablero de 4822 bytes aparecía idéntico en sala y vista. Al moverse el ladrón en otra muestra divergieron las copias. La aplicación prioriza la de partida. No se debe asumir equivalencia permanente. El almacén reemplaza objetos y BoardScreen recalcula topología por identidad de `board.hexes`, aunque HexBoard estabiliza sus capas por clave.

**Proyección del motor.** En Node, mapa fijo con semilla de prueba astra y estado inicial sin piezas, 100 iteraciones de calentamiento y 500 medidas, proyectar y serializar una vez por asiento costó en conjunto 0,23 ms de mediana y 0,37 ms p95 para cuatro, 0,48 y 0,61 ms para seis. Es un microensayo local que excluye red, SQLite y partidas avanzadas. No estima la capacidad del servicio público.

## Verificación y límites

- `pnpm lint` pasó. La primera llamada a `pnpm typecheck` encontró declaraciones desactualizadas de paquetes internos. `pnpm build` regeneró las salidas ignoradas y `pnpm typecheck` pasó en los cinco paquetes. El build del Worker fue un ensayo local. Los paquetes exportan tipos de dist. [CI](../.github/workflows/ci.yml) comprueba tipos antes de compilar y no ejecuta E2E. No se probó un checkout vacío ni CI remota.
- `pnpm test` pasó 85 casos en 23 archivos. Las tres simulaciones del motor con bots y semillas de prueba terminaron con ganador en turnos 89, 98 y 70. Son simulaciones automatizadas independientes del navegador.
- `pnpm test:e2e` dio 13 aprobados y tres omitidos por entorno en configuración de producción local. Tras completar los casos hubo que cerrar el Wrangler local durante la espera de salida de Playwright en Windows. Con preview aislada, `HEXIA_E2E_PREVIEW=1` y el filtro `Bots experimentales|uses existing preview`, pasaron los tres restantes. Se usó un lanzador externo para separar puertos, mantener un trabajador y dirigir capturas fuera del árbol. Los tests de preview utilizan explícitamente las herramientas del anfitrión para preparar inventarios y estados. Las mediciones no las emplearon.
- Cubierto en conjunto por [E2E](../tests/e2e) y unitarias el acceso por código y enlace, aislamiento de salas, seis contextos, concurrencia por última plaza, permisos, recarga, colocación, economía, comercio, ladrón, desarrollo, premios, rotación con bots y varias geometrías de pantalla hasta 2560 × 1440. Varios tests usan clic forzado o movimiento reducido. No prueban por sí solos la precisión táctil ni la experiencia con todas las animaciones.
- Quedan fuera del alcance medido las sesiones de horas, partidas humanas completas hasta victoria en navegador, carga concurrente de producción, dispositivos físicos, tablets dedicadas, Safari, Firefox, lectores de pantalla y pérdida real de red.

Para repetir localmente, usar `pnpm build` y `pnpm --filter @catan/worker dev --var APP_ENV:preview`, abrir [Hexia local](http://127.0.0.1:8787) y crear cuatro plazas. Para pruebas sin bots iniciar el Worker sin esa variable. No se ha modificado la guía de ejecución ni cerrado un hito de producto.
