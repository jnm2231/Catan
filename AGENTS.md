# AGENTS.md — Instrucciones permanentes del proyecto

Este documento define las reglas obligatorias para cualquier desarrollador o agente que trabaje en este repositorio (**Hexia**, juego de mesa hexagonal multijugador web inspirado en Catán).

## 1. Stack tecnológico y restricciones

- **Lenguaje**: TypeScript en modo estricto (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
- **Monorepo**: `pnpm` workspaces (`packages/*`, `apps/*`).
- **Cliente**: React + Vite + SVG/CSS + Zustand.
- **Validación**: Zod en todos los límites externos (HTTP, WebSocket, configuración).
- **Servidor**: Cloudflare Workers con Static Assets + Durable Objects con almacenamiento SQLite + WebSocket Hibernation API.
- **Pruebas**: Vitest (unitarias) y Playwright (integración E2E multijugador).
- **Prohibiciones**:
  - No introducir motores 3D, bases de datos externas ni servicios de pago.
  - No almacenar secretos, tokens ni archivos generados en el repositorio.
  - No usar ilustraciones, logotipos ni recursos oficiales protegidos sin autorización.

## 2. Fronteras arquitectónicas estrictas

1. **`@catan/geometry` y `@catan/engine` deben ser 100 % puros**:
   - Prohibido importar React, APIs del DOM, Cloudflare Workers, Durable Objects o WebSocket.
   - Sin variables globales mutables para representar partidas.
   - Todo cálculo aleatorio debe recibir una función/fuente RNG autorizada por el servidor.
2. **Servidor autoritativo**:
   - El cliente envía intenciones; nunca modifica el estado directamente.
   - El Durable Object valida mensajes, sesiones, reglas legales, aplica acciones atómicamente, persiste en SQLite y proyecta `PlayerView` sin filtrar datos privados de otros jugadores ni orden futuro de mazos.
3. **Modularidad para expansiones**:
   - No dispersar comprobaciones `if (hasExpansion)` por todo el motor o la interfaz.
   - Utilizar puntos de extensión explícitos (`GameModule`, `CompiledRuleSet`, `ClientModulePlugin`).
   - No implementar anticipadamente mecánicas de expansiones no planificadas para el hito actual ni mostrar en la UI expansiones aún no implementadas.
4. **Herramientas internas de desarrollo**:
   - Cualquier herramienta de depuración o escenario de prueba debe usar el motor real y estar completamente deshabilitada en producción.

## 3. Flujo obligatorio por hito

### Antes de implementar
1. Revisar `docs/ARCHITECTURE.md`, `docs/ROADMAP.md` y el código existente.
2. Confirmar criterios de aceptación del hito.

### Durante la implementación
1. Dividir en funcionalidades pequeñas y completas.
2. Incorporar pruebas automatizadas en cada módulo nuevo o modificado.
3. Ejecutar comprobaciones (`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` y `pnpm test:e2e` cuando aplique).
4. Actualizar la documentación afectada (`README.md`, `docs/*`, `CHANGELOG.md`).
5. Hacer commits locales pequeños con **Conventional Commits** en inglés.

### Al finalizar cada hito
- Verificar que todas las pruebas, compilación y tipado pasan sin errores ni simulaciones ocultas.
- Actualizar `docs/ROADMAP.md` y `CHANGELOG.md`.
- Actualizar en `README.md` la sección **"Cómo probar lo nuevo"** sustituyendo íntegramente la de la iteración anterior por la de la versión más reciente (sin acumular instrucciones de hitos pasados).
- Detenerse y esperar autorización explícita antes de comenzar el siguiente hito.

## 4. Política de Git y commits

- Usar Conventional Commits en inglés: `feat(...)`, `fix(...)`, `chore(...)`, `docs(...)`, `test(...)`, `refactor(...)`.
- Un commit por funcionalidad validada; nunca acumular múltiples funcionalidades independientes.
- Prohibido hacer `git commit` de funcionalidades declaradas completas si sus pruebas fallan.
- Prohibido `git push --force`, reescribir historial o eliminar trabajo existente.
- **No ejecutar `git push` sin autorización explícita del propietario del repositorio.**

## 5. Feedback del usuario

He creado en docs el documento FEEDBACK_USUARIO.md, donde iré poniendo problemas y consideraciones que me he ido encontrando mientras pruebo el juego. Debes ir revisando este feedback e incorporandolo, siempre que no tengas tareas mas importantes que realizar.
