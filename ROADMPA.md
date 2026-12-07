# ROADMPA — Seguimiento Maestro de Hitos de Hexia

Listado maestro de todas las fases e hitos planificados para **Hexia** (juego de mesa hexagonal multijugador web inspirado en Catán), marcando los hitos ya completados (`[x]`) y los pendientes (`[ ]`).

## Fase I — Infraestructura y primera versión multijugador

- [x] **Hito 0 — Inicialización del proyecto** *(completado el 2026-12-06)*
  - Monorepo `pnpm`, TypeScript estricto, React + Vite, paquetes `@catan/geometry`, `@catan/protocol`, `@catan/engine`, Worker + Durable Objects SQLite local, Vitest, Playwright, CI en GitHub Actions y documentación obligatoria.
- [x] **Hito 1 — Pantalla principal y creación de salas** *(completado el 2026-12-06)*
  - Identidad visual inicial, pantalla principal, validación de nombre, creación de salas con código único de 6 caracteres, acceso por código y enlace directo, sesiones persistentes por sala, manejo de errores y pruebas E2E multijugador.
- [x] **Hito 2 — Lobby multijugador completo** *(completado el 2026-12-06)*
  - WebSocket con estado en tiempo real para hasta 6 jugadores, selección única de 6 colores accesibles, anfitrión y transferencia, estado «Listo» / presencia, configuración de sala, expulsión, salida voluntaria y reconexión.
- [x] **Hito 3 — Primer despliegue público gratuito** *(completado el 2026-12-06)*
  - Despliegue real en Cloudflare Workers Free (Static Assets + Durable Objects SQLite + WebSocket Hibernation), política de caducidad por Alarms y guía de despliegue paso a paso verificada.

## Fase II — Tablero y fundamentos del juego

- [x] **Hito 4 — Motor geométrico y tablero interactivo** *(completado el 2026-12-06)*
  - Coordenadas axiales, IDs canónicos, topología sin duplicados, generación determinista de tableros 3–4p y 5–6p, renderizado SVG por capas, zoom, pan e inspector de vértices y aristas.
- [x] **Hito 5 — Estado de partida y colocación inicial** *(completado el 2026-12-06)*
  - Máquina de estados autoritativa, colocación inicial en ida y vuelta, regla de distancia, entrega automática de recursos iniciales, puertos ilustrados conectados a la costa y piezas 2.5D.
- [x] **Hito 6 — Turnos, dados y economía** *(completado el 2026-12-07)*
  - Tiradas autoritativas 2d6 mediante RNG criptográfico, producción por poblado y ciudad, regla oficial de escasez del banco, privacidad de manos, reserva del banco, historial de tiradas y fin de turno.
- [x] **Hito 7 — Construcción y progresión** *(completado el 2026-12-07)*
  - Construcción ordinaria de caminos, poblados y ciudades 2.5D (con devolución de poblado), límites de piezas, PV básicos, previsualización 2.5D, sonidos opcionales y transición a partida finalizada.

## Fase III — Juego base completo

- [x] **Hito 8 — Sistema de comercio** *(completado el 2026-12-07)*
  - Comercio con el banco `4:1`, puertos `3:1` y `2:1` calculados por topología costera y ofertas atómicas entre jugadores con aceptación, rechazo parcial/total y cancelación.
- [x] **Hito 9 — Ladrón y descarte de recursos** *(completado el 2026-12-07)*
  - Tirada `7`, descartes simultáneos a la mitad para jugadores con más de 7 cartas, movimiento obligatorio del ladrón (respetando la opción «ladrón amigable») y robo aleatorio de una carta a un rival adyacente.
- [x] **Hito 10 — Cartas de desarrollo** *(completado el 2026-12-07)*
  - Mazo de 25 cartas barajado y oculto en el servidor (14 Caballeros, 5 PV ocultos, 2 Carreteras, 2 Abundancia, 2 Monopolio), restricción de 1 carta por turno y prohibición de jugar cartas no-PV recién compradas.
- [x] **Hito 11 — Bonificaciones y finalización reglamentaria** *(completado el 2026-12-07)*
  - Gran Ruta Comercial (cálculo exacto en grafos con ciclos/ramificaciones y cortes por poblados rivales), Gran Ejército, victoria reglamentaria en turno activo contando PV ocultos y pantalla final detallada de resultados.

## Fase IV — Ampliación de 5–6 jugadores

- [ ] **Hito 12 — Ampliación completa**
  - Tablero y suministros 5–6p, sistema de jugadores emparejados (6.ª ed.) y fase especial de construcción (5.ª ed.), y adaptación completa de la interfaz para 6 jugadores.

## Fase V — Primera versión estable

- [ ] **Hito 13 — Robustez multijugador**
  - Reconexiones en cualquier fase, idempotencia reforzada, sincronización por revisiones, *rate limiting*, caducidad y migraciones de estado.
- [ ] **Hito 14 — Pulido gráfico y experiencia de usuario**
  - Ilustraciones y piezas 2.5D finales, animaciones, sonidos opcionales, chat sencillo, accesibilidad y rendimiento (`< 300 KB` gzip / ~60 FPS / `1366×768`).
- [ ] **Hito 15 — Publicación de la versión 1.0**
  - Batería completa 3–6p, auditoría básica, despliegue y etiqueta `v1.0.0`.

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
