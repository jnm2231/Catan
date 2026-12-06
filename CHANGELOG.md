# Changelog

Todos los cambios relevantes del proyecto se documentan en este archivo siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [Semantic Versioning](https://semver.org/lang/es/).

## [Unreleased]

### Added
- **Hito 0 — Inicialización del proyecto**:
  - Monorepo `pnpm workspaces` con TypeScript en modo estricto (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
  - Documentación obligatoria: `AGENTS.md`, `README.md`, `docs/REQUIREMENTS.md`, `docs/ARCHITECTURE.md`, `docs/GAME_RULES.md`, `docs/PROTOCOL.md`, `docs/ROADMAP.md`, `docs/TESTING.md` y `docs/adr/0001`–`0003`.
  - Paquetes compartidos `@catan/geometry` (coordenadas axiales e IDs canónicos), `@catan/protocol` (esquemas Zod) y `@catan/engine` (PRNG determinista Mulberry32 e interfaz base `GameModule`).
  - Aplicaciones `@catan/worker` (Cloudflare Worker + Durable Object `GameRoom` con SQLite + Static Assets) y `@catan/web` (React 19 + Vite + Zustand).
  - Tooling completo: ESLint 9, Vitest, Playwright y pipeline CI en `.github/workflows/ci.yml`.
- **Hito 1 — Pantalla principal y creación de salas**:
  - Esquemas Zod para salas, nombres de jugador, códigos no ambiguos de 6 caracteres, sesiones y errores tipados en `@catan/protocol`.
  - Endpoints autoritativos `POST /api/rooms`, `GET /api/rooms/:code`, `POST /api/rooms/:code/join` y `GET /api/rooms/:code/session` respaldados por SQLite y expiración con Alarms en `GameRoom`.
  - Identidad visual original (**Hexia**), pantalla principal, acceso por código y por enlace directo `/room/:code`, copia de código/enlace y recuperación de sesión en `sessionStorage` tras recargar.
  - Pruebas unitarias (16/16) y pruebas E2E multijugador con Playwright en contextos independientes.
