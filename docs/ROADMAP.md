# Roadmap de Implementación (`ROADMAP.md`)

Seguimiento oficial de fases e hitos. Un hito solo se marca como completado (`[x]`) tras superar pruebas unitarias, pruebas de integración aplicables, compilación, análisis estático, actualización documental y commits correspondientes.

## Fase I — Infraestructura y primera versión multijugador

- [x] **Hito 0 — Inicialización del proyecto** *(completado el 2026-12-06)*
  - Monorepo `pnpm`, TypeScript estricto, React + Vite, paquetes `@catan/geometry`, `@catan/protocol`, `@catan/engine`, Worker + Durable Objects SQLite local, Vitest, Playwright, CI en GitHub Actions, documentación obligatoria.
- [x] **Hito 1 — Pantalla principal y creación de salas** *(completado el 2026-12-06)*
  - Identidad visual inicial, pantalla principal, validación de nombre, creación de salas con código único, acceso por código y enlace directo, sesiones persistentes por sala, manejo de errores y pruebas E2E multijugador.
- [x] **Hito 2 — Lobby multijugador completo** *(completado el 2026-12-06)*
  - WebSocket con estado en tiempo real para hasta 6 jugadores, selección única de colores, anfitrión y transferencia, estado listo/conexión, configuración de reglas disponibles, expulsión/salida y reconexión.
- [x] **Hito 3 — Primer despliegue público gratuito** *(completado el 2026-12-06)*
  - Despliegue real en Cloudflare Workers Free (Static Assets + Durable Objects SQLite + WebSocket Hibernation), política de caducidad por Alarms y guía paso a paso verificada (`https://hexia-catan.juannicolasmiro.workers.dev`).

## Fase II — Tablero y fundamentos del juego

- [x] **Hito 4 — Motor geométrico y tablero interactivo** *(completado el 2026-12-06)* (coordenadas axiales, IDs canónicos, topología, mapas 3–4p y 5–6p, SVG original, zoom/pan, selección).
- [x] **Hito 5 — Estado de partida y colocación inicial** *(completado el 2026-12-06)* (máquina de estados, colocación inicial en ida y vuelta, regla de distancia, recursos iniciales, puertos ilustrados y piezas 2.5D).
- [x] **Hito 6 — Turnos, dados y economía** *(completado el 2026-12-07)* (tiradas autoritativas 2d6, producción por poblado/ciudad, regla oficial de escasez del banco, privacidad de manos, fin de turno, historial de tiradas y banco visible).
- [x] **Hito 7 — Construcción y progresión** *(completado el 2026-12-07)* (caminos, poblados, ampliación a ciudades 2.5D con devolución de poblado, límites de piezas, PV básicos, victoria al alcanzar el objetivo, previsualización 2.5D y sonidos opcionales).

## Fase III — Juego base completo

- [x] **Hito 8 — Sistema de comercio** *(completado el 2026-12-07)* (comercio banco 4:1, puertos 3:1/2:1 calculados por topología costera y ofertas atómicas entre jugadores con aceptación/rechazo/cancelación).
- [x] **Hito 9 — Ladrón y descarte de recursos** *(completado el 2026-12-07)* (tirada 7, descartes simultáneos >7 cartas, movimiento obligatorio del ladrón con modo amigable opcional y robo aleatorio autorizado).
- [x] **Hito 10 — Cartas de desarrollo** *(completado el 2026-12-07)* (mazo oficial de 25 cartas oculto en servidor, Caballero, Monopolio, Año de la Abundancia, Construcción de Carreteras, PV ocultos y restricción 1/turno).
- [x] **Hito 11 — Bonificaciones y finalización reglamentaria** *(completado el 2026-12-07)* (Gran Ruta Comercial con ciclos/cortes, Gran Ejército ≥3, victoria reglamentaria en turno activo con revelación de PV y desglose final).

## Fase IV — Ampliación de 5–6 jugadores

- [ ] **Hito 12 — Ampliación completa** (tablero y suministros 5–6p, jugadores emparejados 6.ª ed. y fase especial clásica 5.ª ed., adaptación UI para 6 jugadores).

## Fase V — Primera versión estable

- [ ] **Hito 13 — Robustez multijugador** (reconexiones en cualquier fase, idempotencia, revisiones, rate limiting, caducidad, migraciones de estado).
  - Piloto de bots en preview. Admite partidas mixtas y usa las revisiones, proyecciones privadas y alarmas del servidor. La fuerza de juego queda por medir con partidas humanas.
- [ ] **Hito 14 — Pulido gráfico y experiencia de usuario** (ilustraciones y piezas 2.5D finales, animaciones, sonidos opcionales, chat sencillo, accesibilidad, rendimiento <300 KB gzip / ~60 FPS / 1366×768).
  - HUD táctil de partida en vertical y horizontal, con controles contextuales, mano privada bajo demanda y adaptación a las áreas seguras del navegador.
  - Encuadre móvil sin recorte lateral, paneles de comercio con desplazamiento interno y botón de turno adaptado a la fase.
  - [Grabador de trazas de rendimiento](PERFORMANCE-TRACE.md) en preview, con exportación local para diagnosticar cadencia y tirones.
- [ ] **Hito 15 — Publicación de la versión 1.0** (batería completa 3–6p, auditoría básica, despliegue y etiqueta `v1.0.0`).

## Fase VI — Expansión Navegantes

- [ ] **Hito 16 — Geometría marítima y escenarios**
- [ ] **Hito 17 — Barcos y conectividad marítima**
- [ ] **Hito 18 — Pirata, oro y descubrimiento**
- [ ] **Hito 19 — Escenarios y reglas completas (v2.0)**

## Fase VII — Expansión Ciudades y Caballeros

- [ ] **Hito 20 — Mercancías y nueva economía**
- [ ] **Hito 21 — Caballeros**
- [ ] **Hito 22 — Bárbaros y defensa**
- [ ] **Hito 23 — Mejoras de ciudad y metrópolis**
- [ ] **Hito 24 — Cartas de progreso**
- [ ] **Hito 25 — Integración completa de Ciudades y Caballeros (v3.0)**

## Fase VIII — Combinación de expansiones

- [ ] **Hito 26 — Navegantes + Ciudades y Caballeros**
- [ ] **Hito 27 — Validación final y publicación (v4.0)**
