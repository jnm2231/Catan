# Hexia · Continuidad de Astra

## Movimiento del tablero · Candidato para experimental

Se parte de `627d48c`, con la máscara degradada vertical y lateral ya incorporada. La cámara mueve la isla SVG bajo un recorte fijo. Durante la pinza se aumenta temporalmente el detalle hasta 4×. Un toque tras arrastrar o cancelar vuelve a seleccionar el cruce correcto y exige confirmación independiente.

En Chromium con móvil emulado, los intervalos ≥25 ms durante el arrastre a 3× bajaron de 39/193 a 0/141 con cuatro plazas y de 38/204 a 0/141 con seis. En pinza bajaron de 46/214 a 2/152 y de 51/240 a 0/140. Se observó una pausa aislada de 66,7 ms al soltar en seis plazas. Pasaron 159 pruebas unitarias, 15 de navegador, lint, tipos y build. Véanse [método, resultados y límites](HEXIA-MOTION.md).

**Siguiente paso.** Identificar la revisión terminada de Neon antes de integrar en la última experimental y repetir las comprobaciones combinadas. En teléfono físico queda por validar la memoria y la nitidez durante la pinza y el segundo posterior a soltar con seis plazas.

## Separación visual del tablero: soft clipping mediante gradient masking

Sobre `experimental` (a partir de `23955d6`), se sustituyó el corte recto del tablero por un **soft clipping mediante máscaras CSS de degradado** (`mask-image` / `-webkit-mask-image` sobre `.board-svg`): degradado vertical en todos los formatos y composición bidimensional (`mask-composite: intersect` / `-webkit-mask-composite: source-in`) con degradado horizontal en escritorio y móvil horizontal junto a las columnas laterales del HUD.

- **Arquitectura y alcance**:
  - Nuevo cálculo puro y probado en `apps/web/src/lib/board-mask.ts` (`board-mask.test.ts`), integrado exclusivamente en `measure()` de `apps/web/src/components/board/useBoardCamera.ts` (solo al montar o redimensionar el viewport, nunca por fotograma durante pan o zoom).
  - La máscara permanece fija en coordenadas de pantalla, revela directamente el fondo oceánico `<Sea compass />` (olas, arcos cartográficos y rosa de los vientos) y conserva intactos el comportamiento de pan/zoom, `reveal()` con teclado, la superficie de gestos y el aspecto del HUD.
  - Los márgenes de transición (`--board-mask-bleed-top/bottom/left/right` y `--board-mask-x`) se adaptan en `apps/web/src/styles/game.css` y `apps/web/src/styles/mobile-game.css` para escritorio (4 bordes), móvil horizontal (4 bordes compactos) y móvil vertical (eje vertical para mantener nítidos los puertos pegados al borde lateral de pantalla).
- **Validación visual y regresiones**:
  - Inspección visual en Chromium a `1366 × 768` (escritorio), `390 × 844` (móvil vertical) y `800 × 360` (móvil horizontal) en vista inicial y desplazando el tablero ampliado contra los cuatro límites y esquinas.
  - Pasaron `pnpm test` (159 pruebas en 43 archivos, incluidas 5 unitarias de `board-mask.test.ts`), `pnpm typecheck`, `pnpm lint`, `pnpm build` (cliente + Worker en seco) y escenarios E2E de regresión (`hito4-board`, `hito5-setup`, `hud-layout` 3/6 plazas, `menu` y `mobile-hud`).
- **Impacto en rendimiento (Traza de rendimiento integrada, `schemaVersion 1`)**:
  - Comparativa en Chromium local durante ciclos continuos de arrastre (vertical y diagonal en 4 bordes) y rueda de zoom (272 escrituras `camera-transform`, `0` recálculos `viewport-fit` durante el gesto, `0` commits de React en el tablero):
    - **Escritorio 2D (`1366 × 768`, 4 bordes con `mask-composite: intersect`)**: línea base sin máscara `60,00 Hz` (media `16,67 ms`, P95 `16,8 ms`, P99 `16,8 ms`, máx. `16,8 ms`, `0` fotogramas perdidos, `camera-transform` media `0,021 ms`) vs. soft clipping 2D `60,00 Hz` (media `16,67 ms`, P95 `16,7 ms`, P99 `16,8 ms`, máx. `16,8 ms`, `0` fotogramas perdidos, `camera-transform` media `0,025 ms`).
    - **Móvil vertical (`390 × 844`)**: soft clipping `60,00 Hz` (media `16,67 ms`, P95 `16,7 ms`, P99 `16,8 ms`, máx. `16,8 ms`, `0` fotogramas perdidos, `camera-transform` media `0,019 ms`), sin degradación frente a la línea base (`58,31 Hz`, P95 `16,8 ms`, con un pico aislado previo de `199,9 ms` / 11 fotogramas perdidos).

## Recuperación de partida con carga diferida

La candidata de `experimental` parte de `015dd2070244d2254c00a4eccd3ca9886432b3b4`. Reconstruye el arreglo a partir del relevo de carga diferida. Al volver al inicio y retomar una partida, el cliente espera la descarga original del tablero y sus estilos. Si falla, ofrece recargar en la misma sala y mantiene el botón de inicio en su sitio.

Se conservan las optimizaciones del relevo para compartir el cálculo público por revisión, enviar una sola copia del tablero a clientes que lo solicitan y reutilizar la geometría entre vistas. Los clientes anteriores siguen recibiendo la copia de compatibilidad. Para reproducir la recuperación y verificar ambos formatos, compilar con `pnpm build` y ejecutar `pnpm test:e2e menu.spec.ts authoritative-room.spec.ts` con el Worker local.

La prueba de usuario consiste en abrir el enlace de la sala en el mismo navegador del móvil, volver al inicio durante la carga y pulsar el acceso para retomar la partida. La recarga recupera la misma plaza si el navegador guardó la sesión.

El 14 de diciembre pasaron lint, tipado del proyecto y de E2E, compilación en seco del Worker, 152 pruebas unitarias y 28 escenarios E2E en Chromium 158. Se verificaron la recuperación con CSS pendiente, la compatibilidad de formatos y la reconexión con el Worker local. No se repitieron las dos partidas largas ni se probó en un teléfono físico.

## Registro del 13 de diciembre

Actualizado el 13 de diciembre de 2026. **Candidata apta para probar con amigos en experimental.** Verificadas las dos partidas largas, la privacidad del robo y la respuesta con movimiento reducido. La v1.0 sigue pendiente.

## Identificar el punto de partida

- Rama de trabajo `experimental-astra`. Base `6359cb09c9a72782a3ee1b9a643260cb1826779c`, idéntica en `experimental` y `origin/experimental` tras `git fetch --no-tags origin refs/heads/experimental:refs/remotes/origin/experimental`. Cero commits remotos pendientes al preparar la integración.
- Último cambio de código validado **`8dfffcab73950b3ea652adb053252290b99f674d`**, reparto por loseta y robo privado. El registro de continuidad se guarda en un commit de documentación independiente. Para identificarlo exactamente se usa `git log -1 --format=%H -- docs/HEXIA-ESTADO.md`.
- Revisar siempre `git status -sb`, `git log -5 --oneline` y `git diff` antes de editar. Si hay trabajo posterior o cambios locales, conservarlos y comprobar su alcance. Juan ha autorizado integrar esta candidata mediante un merge con dos padres en `experimental` y subir solo esa rama para activar su preview en Cloudflare. Mantener `experimental-astra`, `main` y producción independientes. Nunca forzar el envío. El resto del trabajo de Astra continúa en local.
- Acuerdo de Juan en la conversación, tras dos rondas de propuestas y la orden de empezar, **Costa Serena** con los detalles de fondo de **Atlas de marea** y **Piedra** en la interfaz. Ver [selección y principios](hexia-astra-costas.md). La dirección elegida es clásica y contenida. La ciudad y el camino se han refinado a partir del estudio. Los bocetos no constituyen una aprobación individual de cada pieza final.
- No hay una decisión de Juan pendiente para continuar Astra. Se requeriría su intervención para cambiar sustancialmente la dirección elegida, publicar en producción o empezar un hito de producto posterior. Sin nuevas mecánicas, expansiones, chat ni estrategia adicional de bots. Conservar las restricciones de [AGENTS.md](../AGENTS.md).

## Feedback de Juan

Se revisaron `docs/FEEDBACK_USUARIO.md` y las dos capturas de `docs/user_screenshots/`, `BugColocaciónInicial.png` y `Captura de pantalla 2026-12-13 104348.png`. La segunda muestra las bandas al ampliar. El commit `c2de38791ea07971beeaba97d9783478a23ae391` contiene la sección de feedback de Juan en `AGENTS.md`, [sus observaciones](FEEDBACK_USUARIO.md) y [la captura del segundo camino](user_screenshots/BugColocaciónInicial.png). La segunda captura queda sin seguimiento en el PC original porque incluye el alias del jugador y el código de la sala. Evitar `git add .`. Revisar el feedback al retomar. El criterio de movimiento es mantener controles fijos cuando haya sitio, fundir brevemente los textos y animar solo el desplazamiento inevitable en ambos sentidos, respetando la preferencia del usuario.

## Checklist de salida · Hexia v1.0, juego base

### 1. Antes de integrar en experimental

- [x] Comprobar la base sin cambiar las ramas. `git merge-base --is-ancestor experimental HEAD` devolvió 0. `git ls-remote --exit-code --heads origin refs/heads/experimental` devolvió `6359cb09c9a72782a3ee1b9a643260cb1826779c` el 13 de diciembre. Repetir si se retrasa la integración.
- [x] Resolver el feedback de la partida. Segundo camino, bandas al ampliar, quinto bot, contadores, estabilidad de controles, reparto por loseta y resumen del robo. Confirmar con tres clientes que el observador recibe `null`, ve la transferencia sin identificar la carta y los dos implicados ven el mismo material incluso con movimiento reducido.
- [x] Alcanzar la victoria con tres y cinco bots en el Worker local. Interrumpir y recuperar la conexión en mitad de la partida, recargar resultados y regresar a la sala.
- [x] Revalidar la candidata exacta con lint, tipado, pruebas, build en seco, escenarios de producción local y preview, y partidas largas. Corregir todo fallo que bloquee una acción válida, permita una acción ilegal, filtre información o rompa la recuperación. Guardar identificador y recomendación. **Apta para pruebas privadas.** Autorizada la integración en `experimental` y su preview.

### 2. Antes de declarar v1.0

- [ ] **Reglas y resultado.** Cerrar la regresión del juego base en mapas de 19 y 30 losetas. Confirmar colocación inicial, dados y producción, banco y puertos, intercambio entre jugadores, descarte y ladrón, construcción, mazo privado, premios y desempates aplicables, puntuación y fin. Cubrir las capacidades de 3 a 6 plazas. Verificar que todas las vistas coinciden en el resultado, conservando lo privado hasta el final. El mapa ampliado usa los turnos del juego base.
- [ ] **Robustez y revisión básica.** Revisar aislamiento de salas, permisos, datos privados, sesiones, acciones repetidas y antiguas, desconexiones en decisiones obligatorias y ofertas, caducidad y lectura de partidas anteriores. Comprobar límites de tráfico y errores bajo uso repetido. Ya hay cobertura parcial de revisiones, concurrencia, mazos y descartes. Falta cerrar la revisión y registrar lo que queda fuera de ella.
- [ ] **Partida por enlace con personas.** En redes distintas, crear y compartir una sala, unirse, jugar, interrumpir una conexión y volver con la misma identidad, mano y turno. Completar la victoria y regresar a sala sin perder plazas. La automatización local con navegadores independientes ya prueba estos recorridos por partes. Falta la sesión humana. Usar el [enlace de la preview autorizada](https://experimental-hexia-catan.juannicolasmiro.workers.dev/) tras comprobar qué versión se sirve.
- [ ] **PC y móvil físico.** Revisar a tamaño real entrada, sala, mesa, construir, comerciar, cartas, descarte, robo e historial. En móvil probar ambas orientaciones, zoom, arrastre, teclado, zonas seguras, paso a segundo plano y regreso. Poder terminar sin controles tapados, texto crítico ilegible ni toques involuntarios. Hay pruebas automatizadas y capturas en Chromium de escritorio con emulación táctil. Faltan dispositivos físicos y la valoración humana de la legibilidad y el ritmo.
- [ ] **Rendimiento.** Comparar la candidata con la línea base en escritorio y móvil emulado, con y sin límites de CPU y red. Registrar carga, tiempos de fotograma y picos, respuesta del banco, coste de tareas, memoria, peso, tráfico y partida larga. Corregir regresiones que afecten a jugar. Distinguir las medidas locales del comportamiento real en teléfonos y red pública.
- [ ] **Entrega.** Informe técnico y visual, comparativas, procedencia de recursos, guía de ejecución y pruebas, arquitectura, protocolo, hoja de ruta, cambios, limitaciones, paquete Git y verificación desde copia limpia. Documentar la decisión de salida. La publicación del hito 15 de [la hoja de ruta](ROADMAP.md) incluye despliegue, comprobación de la URL y etiqueta `v1.0.0`. Requiere autorización independiente y queda fuera de este trabajo local.

### 3. Puede esperar a después de v1.0

- Variantes de ilustraciones, detalles decorativos, microajustes de sonido y ritmo sin repercusión jugable y optimizaciones adicionales sin una regresión medida. El modo de seis plazas conserva los turnos base. Los turnos especiales del hito 12, expansiones y cambios de estrategia de bots quedan fuera del encargo. El chat figura en el hito 14 histórico. No existe en esta base y no se ha acordado añadir contenido nuevo. No se da por implementado ni se presupone que Juan lo haya descartado del producto futuro.

## Pasar a otro ordenador sin depender del remoto

Una rama local no viaja con un clon ordinario del remoto. Con el árbol de trabajo verificado, crear desde la raíz un paquete Git completo con **solo la referencia** de Astra y sus antecesores. Guardarlo fuera del repositorio y transferirlo por un medio privado. El archivo incluye únicamente lo confirmado en Git.

```sh
git status -sb
git rev-parse experimental-astra
git bundle create ../hexia-astra.bundle experimental-astra
git bundle verify ../hexia-astra.bundle
git bundle list-heads ../hexia-astra.bundle
```

En el nuevo equipo, elegir una carpeta de destino que todavía no exista. Este método preserva cualquier copia de trabajo previa. El origen de este clon será el paquete local.

```sh
git clone --branch experimental-astra --single-branch ./hexia-astra.bundle Hexia-Astra
cd Hexia-Astra
git status -sb
git rev-parse HEAD
git log -1 --format=%H -- docs/HEXIA-ESTADO.md
```

Comparar HEAD con la referencia del paquete. Si solo se dispone de este archivo de texto y la rama no figura en el remoto, hace falta trasladar el paquete o el repositorio de origen con su directorio Git. Las capturas, medidas brutas y perfiles de navegador se guardan fuera del árbol. No copiar estados de Wrangler, sesiones ni credenciales.

## Recuperar el entorno

Node 22 o superior, pnpm 10.34.9 según `package.json`, Chromium de Playwright. Se usó Node 24 en Windows. Desde la raíz, compilar primero para resolver los tipos de los paquetes internos en una instalación limpia.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm build
pnpm --filter @catan/worker dev
```

Abrir [127.0.0.1:8787](http://127.0.0.1:8787). El Worker sirve la compilación local del cliente y su API. Para desarrollo con recarga, `pnpm dev`. Para probar los bots, detener el servidor anterior y arrancar `pnpm --filter @catan/worker dev --var APP_ENV:preview`. Verificar `environment` en [el endpoint local](http://127.0.0.1:8787/api/health) antes de probar. El build de Worker usa `--dry-run`.

## Avance y mapa de código

| Estado | Trabajo y referencias |
| --- | --- |
| Hecho · fases 0 a 3 | Rama desde la experimental actualizada, [auditoría, métricas iniciales y plan](hexia-astra-transformation.md), [tres propuestas](hexia-astra-direccion-artistica.md), segunda ronda y elección. Commits de `34f5c1d` a `aebe958`. |
| Hecho · autoridad | `241757e`, `6d42eb8`, `d26b30a`, `ff875d1`. Mazo privado, descartes, plazas, revisiones y reintentos, reconexión y presencia. Mirar `packages/engine/src`, `packages/protocol/src`, `apps/worker/src/durable-objects/game-room.ts`, `apps/web/src/store/useRoomStore.ts` y `tests/e2e/authoritative-room.spec.ts`. |
| Hecho · ritmo del servidor | `2e76630`. Pausas por acontecimiento, tres velocidades y plazo para responder a ofertas. Solo se ofrecen bots en preview. El cliente ya adapta los efectos a estos tiempos. |
| Hecho · identidad y entrada | `715fbab`, `feefd7f`, `24d12fa`, `5c02eeb`. Piedra mantiene la clave interna `ore`. Pantallas de entrada y sala, identidad de jugadores, invitaciones, ajustes. En `apps/web/src/components` ver `art/`, `icons/`, `HomeScreen.tsx`, `RoomPlayers.tsx`, `Dialog.tsx` y `Preferences.tsx`. |
| Hecho · superficie de juego | `235be88`, `a22d691`, `1073953`, `7c5c826`. Costas, terrenos, números, edificios, caminos, ladrón, puertos, encuadre, cámara y selección con teclado o confirmación táctil. Ver `packages/geometry/src`, `apps/web/src/components/board` y `apps/web/src/lib/island-projection.ts`. |
| Hecho · comercio | `d615d53`, `316e8f4`. Oferta rechazada protegida en el motor. Banco y puertos, ofertas generales y directas, resumen y plazos de bots. En `apps/web/src` ver `components/TradePanel.tsx`, `TradeOffer.tsx`, `Quantity.tsx`, `lib/exchange.ts` y `styles/exchange.css`. |
| Hecho · descarte y ladrón | `4a48103`. Selección limitada a la mano, persistencia durante descartes simultáneos, protección de doble toque tras tirar y diálogo de robo. Ver `RobberPanel.tsx`, `ResourceSelection.tsx` y `lib/roll-guard.ts`. |
| Hecho · cartas de desarrollo | `b3daaf3`. Cinco estampas originales, mazos privados, estados por turno, teclado y gestos. `DevCardsPanel.tsx`, `DevCardDetails.tsx`, `icons/DevCardArt.tsx`, `useCardDrag.ts`, `lib/card-action.ts`, `tests/e2e/match.ts` y `development.spec.ts`. |
| Hecho · marco de partida | `766191f`. Vista de Costa Serena para escritorio y táctil. Ver `apps/web/src/components/BoardScreen.tsx`, `components/game/`, `ActionLogDrawer.tsx`, `BuildingCostsPanel.tsx`, `lib/turn-presentation.ts`, `lib/build-options.ts`, `styles/game.css`, `game-dialogs.css`, `mobile-game.css` y `tests/e2e/{hud-layout,mobile-hud}.spec.ts`. Historial por turnos, ficha pública y puntos privados, recursos que abren el banco, acciones y costes del motor, confirmación de salida y resultados con desglose. |
| Hecho · animaciones y ritmo | `f8a64a6`. En `apps/web/src/animations/{presentation,travel,useAnimationManager}.ts`, `lib/animation-prefs.ts` y `styles/motion.css`. Reparto agrupado por persona y material, dados, dorsos, premios y cancelación ante cambios de partida o de preferencias. |
| Hecho · partida completa | `d2d41b1`. `tests/e2e/full-match.spec.ts`, `watch-room.ts` y `bots.spec.ts`. Una plaza automatizada desde su propia vista y tres bots del servidor hasta la victoria. Los dados y el mazo los decide el Worker local. Sin conceder recursos ni forzar resultados. |
| Hecho · inspección y cámara | `38eb63f`. `BoardTargets.tsx` separa la colocación de la selección. Se borra el aro al cerrar la consulta. `HexBoard.tsx`, `useBoardCamera.ts` y `styles/game.css` recortan solo la isla al hacer zoom y mantienen el mar sin bandas. Se conserva la superficie de gestos y la cámara sigue el foco del teclado cuando sale del encuadre. |
| Hecho · quinta plaza de bot | `dc64366`. `packages/protocol/src/lobby-config.ts` permite de cero a cinco bots en preview. El cliente y el Worker comparten el límite por plazas libres. Un segundo humano reduce el máximo a cuatro en la sala de seis. |
| Hecho · reconexión con ambos mapas | `d74d21b`. `tests/e2e/full-match.spec.ts` interrumpe el WebSocket en el turno del jugador y `watch-room.ts` espera otro WELCOME. La prueba compara el contenido completo para ese jugador antes y después y sigue hasta la victoria con tres y cinco bots. |
| Hecho · contadores de jugadores | `ef0a1e7`. `components/game/Players.tsx`, `components/icons/LineIcon.tsx`, `styles/game.css` y `styles/mobile-game.css`. Desarrollo y caballeros por persona visibles en mesa. Si la columna es estrecha, el total de recursos se consulta en la ficha. Las pantallas verticales reservan la fila de premios para evitar que la isla salte. |
| Hecho · estabilidad de los controles | `f5ff328`. `RoomScreen.tsx`, `RoomPlayers.tsx`, `LobbyConfigPanel.tsx`, `HomeScreen.tsx`, `game/Players.tsx`, `game/Turn.tsx`, `lib/use-layout-motion.ts` y estilos. Avisos en huecos reservados, fundido de 160 ms y desplazamientos verticales de 180 ms solo al cambiar la distribución. Se compensa el scroll del selector activo. El modo reducido y la desactivación de efectos anulan las transiciones. |
| Hecho · reparto por loseta y robo privado | `8dfffca`. En `apps/web/src/animations/{animation-utils,presentation,travel,useAnimationManager}.ts`, `ResourceFlightAnimation.tsx`, `lib/animation-prefs.ts` y `components/game/{Turn,ResourceSummary}.tsx`. Las fichas conservan color y forma por plaza, se detienen sobre su loseta y evitan superposiciones en las esquinas. Los totales por persona se agrupan en el turno y se pueden consultar en el historial. El robo indica quién pierde y quién gana una carta, sin descubrirla a terceros. Se mantiene el ritmo del Worker. |
| Hecho · candidata para amigos | `8dfffca` y documentación en `96dcb23`. Feedback original en `c2de387`. Pasan 147 unitarias y los 27 escenarios de navegador entre ambas configuraciones. |
| Hecho · soft clipping del tablero | Máscaras CSS de degradado (vertical y horizontal en escritorio/móvil horizontal; vertical en móvil vertical) en `apps/web/src/lib/board-mask.ts`, `useBoardCamera.ts`, `styles/game.css` y `styles/mobile-game.css`. Validado en los tres formatos con trazas de rendimiento a `60,00 Hz` y `0` jank. |
| En curso · fase 7 | Comprobar la preview de la candidata, medir carga, red, memoria y tiempos de fotograma, comparar y corregir. |
| Pendiente · fase 8 | Inspección visual final, pruebas de recuperación y de todas las plazas. Repetir la regresión tras cambios. |
| Pendiente · fase 9 | Completar el informe en español con pruebas, licencias, capturas comparativas y mediciones. Actualizar README, arquitectura, protocolo, pruebas, hoja de ruta, registro de cambios y este archivo. Entregar el paquete actualizado fuera del repositorio. |

## Validación efectuada

### Controles anteriores a la renovación del marco de partida

- `pnpm lint`, `pnpm typecheck` y `pnpm test` pasaron, con 110 pruebas en 32 archivos. `pnpm --filter @catan/web build` pasó. Tras ajustar el contador y la captura se repitieron ESLint de los archivos afectados, tipos del cliente, build web y la prueba móvil de preview.
- Worker real de Wrangler con Chromium, un trabajador de Playwright. Se usó un lanzador local externo para aislar el servidor y guardar las capturas fuera del proyecto. En configuración local de producción, `node <carpeta-de-pruebas>/runner.cjs prod hito8-trade mobile-hud hud-layout` pasó 3 escenarios y omitió el exclusivo de preview. En preview, `node <carpeta-de-pruebas>/runner.cjs preview mobile-hud bots.spec -g "uses existing preview|Bots experimentales"` pasó 3 de 3. Se repitió el escenario de transacciones y premios con comprobación del resaltado de Piedra a 800 × 260 y pasó.
- Para reproducir con los archivos del repositorio, usar el servidor de la configuración correspondiente en el puerto 8787 y otra consola. En producción local, `pnpm exec playwright test hito8-trade mobile-hud hud-layout`. En preview, establecer `HEXIA_E2E_PREVIEW=1` en esa consola y ejecutar `pnpm exec playwright test mobile-hud bots.spec -g "uses existing preview|Bots experimentales"`. Aún falta la ejecución completa de cierre de Astra.
- Sin bloqueo de implementación. Las simulaciones de motor con ganador y los turnos reales observados son pruebas distintas. Las mediciones hasta ahora proceden de Chromium en un ordenador con emulación, sin validación en teléfonos físicos ni despliegue público.

- **descarte y ladrón**. Pasaron `pnpm exec eslint apps/web/src tests/e2e`, `pnpm --filter @catan/web typecheck`, `pnpm test apps/web/src` (35), build web y Playwright en producción local con `mobile-hud hito6-7-gameplay hito9-11` (3). En preview se repitió `mobile-hud -g "uses existing preview" --repeat-each=4` con cuatro éxitos tras corregir una pulsación que elegía Piedra al tirar un 7 en horizontal.

- **cartas de desarrollo**. 39 pruebas web, ESLint, tipos y build del cliente. Playwright local en producción con `hud-layout mobile-hud hito9-11` (3). Preview con `development` (2 repeticiones seguidas) y `mobile-hud -g "uses existing preview" --repeat-each=3` (3). Se comprobaron compra, carta bloqueada, juego y cancelación, privacidad, Monopolio, Abundancia y caminos gratis sin reemplazar el RNG.

### Control del marco de partida

- `pnpm lint`, `pnpm typecheck`, `pnpm test` (123 en 37 archivos) y `pnpm build` con Worker en seco. Chromium con Wrangler local. En producción, `node <carpeta-de-pruebas>/runner.cjs prod` (17, más 4 exclusivos de preview omitidos). En preview, `node <carpeta-de-pruebas>/runner.cjs preview development mobile-hud bots.spec -g "plays development|uses existing preview|Bots experimentales"` (4). Para reproducir con el servidor en el puerto 8787, usar `pnpm exec playwright test` o `pnpm exec playwright test development mobile-hud bots.spec -g "plays development|uses existing preview|Bots experimentales"` con `HEXIA_E2E_PREVIEW=1` en preview.
- Revisadas 22 resoluciones con texto normal y muy grande, desde 320 × 568 y 800 × 260. Corregidos el cierre táctil de las cartas, las filas de jugadores, el contraste con zoom y los contadores de dos cifras. Tras un fallo intermitente al colocar el primer poblado se espera la conexión de todos los clientes y se verifica el mensaje enviado. `pnpm exec playwright test hud-layout -g "3 players" --repeat-each=5` pasó cinco veces. Los resultados se han probado en renderizado estático. La prueba de victoria posterior se recoge abajo.
- En el entorno aislado de Windows, `pnpm test:e2e` mostró los escenarios completados y se quedó a la espera del cierre del servidor. Se interrumpió ese proceso. Con Wrangler independiente pasó y la repetición de `pnpm test:e2e --output <carpeta-externa>` fuera del entorno aislado también terminó con código 0 (17 aprobados y 4 exclusivos de preview omitidos). No hay un bloqueo del juego. Para separar el arranque en otro equipo, dejar el Worker abierto en una consola y ejecutar las pruebas contra él en otra sin `CI`.

- **Animaciones y ritmo**. `pnpm lint`, `pnpm typecheck`, `pnpm test` (132 en 39 archivos) y `pnpm build` correctos. Con Wrangler de producción local, `pnpm exec playwright test animations mobile-hud hito6 hito8` (4) y `pnpm exec playwright test animations --repeat-each=3` (3). En preview se repitieron los 4 escenarios de cartas, móvil y bots. Se verificaron los dorsos para terceros, las cantidades, la tirada real, el cambio de preferencia del sistema durante el reparto y la limpieza de efectos.

- **Partida completa**. Con el Worker de preview, activar `HEXIA_E2E_PREVIEW=1` y `HEXIA_LONG_MATCH=1` en la consola de pruebas y ejecutar `pnpm exec playwright test full-match`. Pasó en Chromium tras 110 turnos hasta 10 PV. Verificados los cuatro desgloses, mostrar el tablero, reabrir resultados, reconectar tras recarga con la misma revisión y volver a la sala con los cuatro jugadores. 566 mensajes con vista, 18 784 742 bytes UTF-8 y 343,4 s hasta victoria. Se guarda `match.json` en la salida de Playwright. También pasaron los dos escenarios de `pnpm exec playwright test bots.spec -g "Bots experimentales"` en preview, ESLint y TypeScript estricto de las pruebas.

- **Inspección y cámara**. Pasaron `pnpm exec eslint apps/web/src tests/e2e`, TypeScript estricto de E2E, `pnpm --filter @catan/web typecheck`, `pnpm test apps/web/src` (55), build web y `pnpm exec playwright test hito4 hito5 menu mobile-hud hud-layout` (8 en producción local, 1 adicional en preview). Se repitieron 5 escenarios tras añadir seguimiento del foco. Comprobados segundo camino, inspección, zoom, arrastre, rotación, pantalla completa, márgenes simulados y capturas sin franjas en 1366 × 768 y 800 × 260.

- **Quinta plaza de bot**. `pnpm lint`, `pnpm typecheck`, `pnpm test` (133) y `pnpm build` correctos. En preview `pnpm exec playwright test bots.spec -g "cinco bots|permisos" --repeat-each=3` pasó 6 de 6 tras sustituir el clic forzado de la prueba inicial por una pulsación con el control disponible y esperar a que el servidor confirme el orden. En producción local pasó `pnpm exec playwright test bots.spec -g "el lobby sin bots"`.

- **Reconexión con ambos mapas**. Con `HEXIA_E2E_PREVIEW=1` y `HEXIA_LONG_MATCH=1` en preview, `pnpm exec playwright test full-match -g "3 bots"` (1) y `pnpm exec playwright test full-match -g "5 bots"` (1). Cuatro jugadores, reconexión en turno 13 y victoria en turno 77, 376 mensajes con vista, 12 297 590 bytes. Seis jugadores, reconexión en turno 10 y victoria en turno 101, 534 mensajes, 20 568 694 bytes. Ambas alcanzaron 10 PV y pasaron la reapertura, recarga de resultados y vuelta a la sala. Duración hasta victoria 238 y 358 s respectivamente con ritmo rápido y una plaza automatizada. Se cerró el socket de la página en la prueba, sin simular conectividad de una red móvil física.

- **Contadores de jugadores**. Pasaron las 55 pruebas del cliente, ESLint, tipos de cliente y pruebas, build web, `pnpm exec playwright test animations hud-layout mobile-hud` en producción local (4) y `pnpm exec playwright test mobile-hud -g "uses existing preview"` en preview (1). Se compararon compras y tres caballeros desde otro jugador, manteniendo las caras privadas. Se repitieron comercio y móvil tras alinear los iconos en las fichas. Se revisaron 27 tamaños con 4 y 6 jugadores, letra normal y muy grande. Se corrigió un desbordamiento en 430 × 932.

- **Estabilidad de los controles**. ESLint, TypeScript de cliente y E2E, `pnpm test apps/web/src` (55) y build web correctos. `pnpm exec playwright test menu hito2 hud-layout mobile-hud animations` (10 en producción local, 1 exclusivo de preview omitido). En preview, `pnpm exec playwright test menu bots.spec -g "holds the lobby|mantiene el selector|cinco bots|permisos|entra desde móvil"` (5). Además se repitió `bots.spec -g "mantiene el selector" --repeat-each=3`. Se midieron posiciones y animaciones al activar y retirar los avisos y al pasar de 0 a 5 bots y viceversa con y sin movimiento, desde 360 × 640 y a 1366 × 768.

- **Reparto por loseta y robo privado**. Pasaron `pnpm lint`, `pnpm typecheck`, `pnpm test` (147 en 40 archivos), `pnpm build` en seco y TypeScript estricto de E2E. En producción local `pnpm exec playwright test animations mobile-hud hito6 hud-layout hito8` (6 y 1 omitido de preview). Con `HEXIA_E2E_PREVIEW=1`, `pnpm exec playwright test mobile-hud -g "uses existing preview"` (1). También se repitieron 3 veces `mobile-hud -g "keeps the live"` y 3 veces `mobile-hud -g "uses existing preview"` antes del último ajuste en horizontal. Se corrigieron la búsqueda de huecos junto al borde y una lectura de prueba anterior a la recepción del mensaje en todos los clientes. En un robo por caballero, dos ventanas con movimiento reducido compartieron el recurso sin vuelo y la tercera recibió `null`, vio el dorso y ningún material en el resumen. Se comprobó el reparto frente al estado real en 320 × 568, 667 × 320 y 1366 × 768. Los plazos de los tres ritmos se verificaron por separado.

### Regresión de la candidata para amigos

Mismo código que `8dfffca`. Pasaron `pnpm lint`, `pnpm typecheck`, TypeScript estricto de E2E, `pnpm test` (147 en 40 archivos) y `pnpm build` con Worker en seco. JS, CSS y HTML suman 153,31 kB gzip según Vite. Con Wrangler local y Chromium se completaron los 27 escenarios sin sustituir el motor.

- `pnpm test:e2e` con configuración de producción local, 19 aprobados y 8 exclusivos de preview omitidos en esa ejecución.
- Con el Worker en preview y `HEXIA_E2E_PREVIEW=1`, `pnpm exec playwright test development mobile-hud bots.spec -g "plays development|uses existing preview|Bots experimentales"` pasó 6 de 6.
- En la misma configuración con `HEXIA_LONG_MATCH=1`, `pnpm exec playwright test full-match` por separado con `-g "3 bots"` y `-g "5 bots"`, 2 de 2. Cuatro plazas, reconexión en el turno 13, victoria en el 91 en 313,5 s, 471 mensajes con vista y 15 521 112 bytes. Seis plazas, reconexión en el 12, victoria en el 65 en 249,2 s, 359 mensajes y 13 738 906 bytes. En ambos casos 10 PV, recarga de resultados y vuelta a la sala con todas las plazas. Son bytes UTF-8 observados por un cliente, antes de compresión de transporte.

## Siguiente paso ejecutable

Comparar el árbol del merge con el de Astra antes del envío. Confirmar `git ls-remote --heads origin refs/heads/experimental`, entorno de preview en `/api/health`, HTML y recursos frente a la candidata. Registrar la comprobación y volver a `experimental-astra` para las mediciones. La partida por enlace con amigos, el móvil físico y la publicación de v1.0 son comprobaciones separadas.
