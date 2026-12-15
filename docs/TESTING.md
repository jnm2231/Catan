# Estrategia y Procedimientos de Prueba (`TESTING.md`)

## 1. Pirámide de pruebas

1. **Pruebas unitarias (`pnpm test` — Vitest)**:
   - Cubren `@catan/geometry`, `@catan/protocol`, `@catan/engine` y utilidades puras de `@catan/worker`.
   - Verifican invariantes deterministas, validaciones Zod, generación de códigos/tokens, identidad canónica de vértices/aristas y reglas puras del juego.
2. **Análisis estático y compilación (`pnpm lint`, `pnpm typecheck`, `pnpm build`)**:
   - ESLint 9 + TypeScript estricto en todos los paquetes del monorepo.
   - Compilación real de paquetes, bundle Vite de `apps/web` y bundle/dry-run de `apps/worker`.
3. **Pruebas de integración E2E multijugador (`pnpm test:e2e` — Playwright)**:
   - Se ejecutan contra `wrangler dev` sirviendo el bundle compilado de `apps/web` como Static Assets y ejecutando Durable Objects con SQLite locales.
   - Emplean múltiples `BrowserContext` independientes para simular distintos jugadores sin compartir cookies ni almacenamiento.

## 2. Comandos de verificación

```bash
pnpm lint       # Comprueba estilo y reglas estáticas
pnpm typecheck  # Comprueba tipos TypeScript estrictos en todo el workspace
pnpm test       # Ejecuta todas las pruebas unitarias con Vitest
pnpm build      # Compila paquetes, cliente Vite y Worker
pnpm test:e2e   # Ejecuta pruebas multijugador con Playwright
```

El [ensayo de movimiento del tablero](HEXIA-MOTION.md) es optativo. Compara arrastre y pinza con cuatro y seis plazas en el Worker local de preview. La cadencia depende del equipo y se analiza en pruebas emparejadas, fuera de los umbrales de CI.

## 3. Cobertura obligatoria en hitos posteriores

- Identidad única de vértices y aristas y grafos con ciclos/islas.
- Conservación y escasez de recursos en banco.
- Validación de construcciones, comercio atómico y decisiones simultáneas.
- Privacidad estricta de `PlayerView` (cero filtraciones de manos o mazos).
- Reconexión, idempotencia de `actionId`, recuperación tras hibernación/reinicio y hasta **6 contextos de navegador simultáneos** en Playwright.
- Pruebas de regresión continuas del juego base al añadir cada expansión.
