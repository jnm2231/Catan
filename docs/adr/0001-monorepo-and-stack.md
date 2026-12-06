# ADR 0001: Monorepo `pnpm` y Stack Base

- **Estado**: Aceptada
- **Fecha**: 2026-12-06

## Contexto
El proyecto requiere compartir contratos de red, geometría hexagonal y motor de reglas puro entre cliente y servidor, manteniendo compilación rápida, tipado estricto y tamaño de bundle reducido.

## Decisión
- Utilizar `pnpm workspaces` con paquetes separados (`@catan/geometry`, `@catan/protocol`, `@catan/engine`) y aplicaciones (`@catan/web`, `@catan/worker`).
- TypeScript en modo estricto (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
- Cliente con React + Vite + SVG/CSS + Zustand; validación externa con Zod; pruebas con Vitest y Playwright.

## Consecuencias
- El motor permanece aislado sin dependencias de UI ni infraestructura.
- Los esquemas Zod garantizan contratos idénticos en cliente y servidor.
- Requiere disciplina de compilación en orden de dependencias del workspace.
