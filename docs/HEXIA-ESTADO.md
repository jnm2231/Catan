# Hexia · Continuidad de Astra

Actualizado el 13 de diciembre de 2026. **En curso, fase 4.** Último bloque verificado, cartas de desarrollo.

## Identificar el punto de partida

- Rama de trabajo exclusiva `experimental-astra`, local y sin publicar. Base comprobada `6359cb09c9a72782a3ee1b9a643260cb1826779c`. Se mantienen intactas `main` y `experimental`.
- Último cambio de código validado **`b3daaf30be9202378786b2124f5e45091cb9448b`**, cartas de desarrollo. El registro de continuidad se guarda en un commit de documentación independiente. Para identificarlo exactamente se usa `git log -1 --format=%H -- docs/HEXIA-ESTADO.md`.
- Revisar siempre `git status -sb`, `git log -5 --oneline` y `git diff` antes de editar. Si hay trabajo posterior o cambios locales, conservarlos y comprobar su alcance. Sin reescritura, integración, push ni despliegue. La instrucción más reciente de Juan es mantener los puntos de control locales.
- Acuerdo de Juan en la conversación, tras dos rondas de propuestas y la orden de empezar, **Costa Serena** con los detalles de fondo de **Atlas de marea** y **Piedra** en la interfaz. Ver [selección y principios](hexia-astra-costas.md). La dirección elegida es clásica y contenida. La ciudad y el camino se han refinado a partir del estudio. Los bocetos no constituyen una aprobación individual de cada pieza final.
- No hay una decisión de Juan pendiente para continuar Astra. Se requeriría su intervención para cambiar sustancialmente la dirección elegida, publicar o empezar un hito de producto posterior. Sin nuevas mecánicas, expansiones, chat ni estrategia adicional de bots. Conservar las restricciones de [AGENTS.md](../AGENTS.md).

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
| Hecho · ritmo del servidor | `2e76630`. Pausas por acontecimiento, tres velocidades y plazo para responder a ofertas. Solo se ofrecen bots en preview. Falta integrar la presentación del cliente con estos tiempos. |
| Hecho · identidad y entrada | `715fbab`, `feefd7f`, `24d12fa`, `5c02eeb`. Piedra mantiene la clave interna `ore`. Pantallas de entrada y sala, identidad de jugadores, invitaciones, ajustes. En `apps/web/src/components` ver `art/`, `icons/`, `HomeScreen.tsx`, `RoomPlayers.tsx`, `Dialog.tsx` y `Preferences.tsx`. |
| Hecho · superficie de juego | `235be88`, `a22d691`, `1073953`, `7c5c826`. Costas, terrenos, números, edificios, caminos, ladrón, puertos, encuadre, cámara y selección con teclado o confirmación táctil. Ver `packages/geometry/src`, `apps/web/src/components/board` y `apps/web/src/lib/island-projection.ts`. |
| Hecho · comercio | `d615d53`, `316e8f4`. Oferta rechazada protegida en el motor. Banco y puertos, ofertas generales y directas, resumen y plazos de bots. En `apps/web/src` ver `components/TradePanel.tsx`, `TradeOffer.tsx`, `Quantity.tsx`, `lib/exchange.ts` y `styles/exchange.css`. |
| Hecho · descarte y ladrón | `4a48103`. Selección limitada a la mano, persistencia durante descartes simultáneos, protección de doble toque tras tirar y diálogo de robo. Ver `RobberPanel.tsx`, `ResourceSelection.tsx` y `lib/roll-guard.ts`. |
| Hecho · cartas de desarrollo | `b3daaf3`. Cinco estampas originales, mazos privados, estados por turno, teclado y gestos. `DevCardsPanel.tsx`, `DevCardDetails.tsx`, `icons/DevCardArt.tsx`, `useCardDrag.ts`, `lib/card-action.ts`, `tests/e2e/match.ts` y `development.spec.ts`. |
| En curso · fase 4 | Terminar HUD de escritorio y táctil, historial y victoria. Revisar `BoardScreen.tsx`, `RobberPanel.tsx`, `DevCardsPanel.tsx`, `styles/app.css`, `styles/mobile-game.css` y `animations/useAnimationManager.ts`. Aún se ve parte de la interfaz anterior. |
| Pendiente · fases 5 a 8 | Inspección visual integral con rotación y zonas seguras. Probar partida completa contra bots con Worker, reconexión, victoria, privacidad, modo reducido, pruebas completas en ambas configuraciones. Medir de nuevo carga, red, memoria y tiempos de fotograma, comparar y corregir. |
| Pendiente · fase 9 | Completar el informe en español con pruebas, licencias, capturas comparativas y mediciones. Actualizar README, arquitectura, protocolo, pruebas, hoja de ruta, registro de cambios y este archivo. Entregar el paquete actualizado fuera del repositorio. |

## Validación efectuada

- `pnpm lint`, `pnpm typecheck` y `pnpm test` pasaron, con 110 pruebas en 32 archivos. `pnpm --filter @catan/web build` pasó. Tras ajustar el contador y la captura se repitieron ESLint de los archivos afectados, tipos del cliente, build web y la prueba móvil de preview.
- Worker real de Wrangler con Chromium, un trabajador de Playwright. Se usó un lanzador local externo para aislar el servidor y guardar las capturas fuera del proyecto. En configuración local de producción, `node <carpeta-de-pruebas>/runner.cjs prod hito8-trade mobile-hud hud-layout` pasó 3 escenarios y omitió el exclusivo de preview. En preview, `node <carpeta-de-pruebas>/runner.cjs preview mobile-hud bots.spec -g "uses existing preview|Bots experimentales"` pasó 3 de 3. Se repitió el escenario de transacciones y premios con comprobación del resaltado de Piedra a 800 × 260 y pasó.
- Para reproducir con los archivos del repositorio, usar el servidor de la configuración correspondiente en el puerto 8787 y otra consola. En producción local, `pnpm exec playwright test hito8-trade mobile-hud hud-layout`. En preview, establecer `HEXIA_E2E_PREVIEW=1` en esa consola y ejecutar `pnpm exec playwright test mobile-hud bots.spec -g "uses existing preview|Bots experimentales"`. Aún falta la ejecución completa de cierre de Astra.
- Sin bloqueo de implementación. Las simulaciones de motor con ganador y los turnos reales observados son pruebas distintas. Las mediciones hasta ahora proceden de Chromium en un ordenador con emulación, sin validación en teléfonos físicos ni despliegue público.

- **descarte y ladrón**. Pasaron `pnpm exec eslint apps/web/src tests/e2e`, `pnpm --filter @catan/web typecheck`, `pnpm test apps/web/src` (35), build web y Playwright en producción local con `mobile-hud hito6-7-gameplay hito9-11` (3). En preview se repitió `mobile-hud -g "uses existing preview" --repeat-each=4` con cuatro éxitos tras corregir una pulsación que elegía Piedra al tirar un 7 en horizontal.

- **cartas de desarrollo**. 39 pruebas web, ESLint, tipos y build del cliente. Playwright local en producción con `hud-layout mobile-hud hito9-11` (3). Preview con `development` (2 repeticiones seguidas) y `mobile-hud -g "uses existing preview" --repeat-each=3` (3). Se comprobaron compra, carta bloqueada, juego y cancelación, privacidad, Monopolio, Abundancia y caminos gratis sin reemplazar el RNG.

## Siguiente paso ejecutable

Revisar `BoardScreen.tsx`, `styles/app.css`, `styles/mobile-game.css` y los estudios de Costa Serena. Crear el HUD de jugadores, turno, inventario, acciones, historial y resultados. Integrar el aviso del ladrón en el turno sin cubrir el mapa. Probar desde 320 × 568 y 800 × 260 hasta escritorio de alta resolución.
