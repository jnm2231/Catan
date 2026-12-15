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

## Fase IV — Mesa ampliada

- [x] **Hito 12 — Partidas de 5–6 jugadores con turnos del juego base**. Tablero de 30 terrenos, 11 puertos y sala para seis plazas. La elección del sistema de turnos se reserva para la fase VIII.

## Fase V — Horizontes

La primera iteración se limita a **Continente** con todo el mapa visible. La capacidad de la sala y la expansión se eligen por separado. Se mantienen los turnos del juego base también con 5–6 jugadores. Conservamos los identificadores de los hitos para mantener las referencias históricas. El orden de trabajo lo indican las fases.

- [ ] **Hito 16 — Geometría marítima y mapa de Continente**
  - Generación procedural para 3–4 y 5–6 jugadores. Islas menores (2–5) y extensión marítima (reducida, normal o amplia) aleatorias por defecto. Las propuestas visuales son ejemplos de resultados.
  - Generar mapas propios reproducibles por semilla. Comprobar conectividad, acceso a recursos, puertos y espacio de salida al mar. Reservar la colocación inicial al continente.
  - Mar de Bajíos y seis ondas originales alrededor de todo el perímetro navegable. Encuadrar el mapa completo en escritorio y móvil.
- [ ] **Hito 17 — Barcos y rutas mixtas**. Construcción, desplazamiento y continuidad entre caminos y barcos. Mercante de vela curva. Panel de construcción en dos filas (Camino, Barco, Poblado / Ciudad, Desarrollo) y lista compacta en móvil vertical.
- [ ] **Hito 18 — Pirata, oro y colonización**. Elección entre ladrón y pirata, selección de recursos y fichas de victoria. Cada jugador recibe 2 PV adicionales por su primer poblado en cada isla menor, aunque otros ya estén allí. Comprobar que la mejora a ciudad conserva la bonificación sin duplicarla.
- [ ] **Hito 19 — Integración de Horizontes**. Adaptar cartas, bots, configuración, reconexión y pruebas multijugador. Ampliar el selector a 8–16 PV con 10 por defecto en el juego base y 14 en Horizontes. Incorporar en la creación de partida un botón de manual junto a cada ampliación disponible, con diagramas SVG propios, ejemplos y navegación accesible. Verificar que el juego base conserva su funcionamiento.

## Fase VI — Dominios

- [ ] **Hito 20 — Mercancías y nueva economía**
- [ ] **Hito 21 — Caballeros**
- [ ] **Hito 22 — Bárbaros y defensa**
- [ ] **Hito 23 — Mejoras de ciudad y metrópolis**
- [ ] **Hito 24 — Cartas de progreso**
- [ ] **Hito 25 — Integración completa de Dominios**. Incluir manual ilustrado y pruebas para ambos tamaños de mesa.

## Fase VII — Combinación de expansiones

- [ ] **Hito 26 — Horizontes y Dominios**. Verificar reglas compartidas, compatibilidad de módulos, bots y manuales.

## Fase VIII — Nuevos mapas y variantes

- [ ] **Hito 28 — Mapas de Horizontes**. Añadir Archipiélago (islas de importancia similar) y generación libre con restricciones de equilibrio y acceso.
  - Panel avanzado de generación con miniaturas SVG de cada modalidad, vista previa del mapa, controles de islas, océano, oro y distancia, niebla, regeneración, semillas favoritas y acciones para restablecer o aplicar los ajustes.
- [ ] **Hito 29 — Niebla de exploración**. Descubrir casillas al explorarlas. El servidor mantendrá ocultos los datos sin revelar, incluso tras una reconexión.
- [ ] **Hito 30 — Selector de turnos para 5–6 jugadores**. Permitir al anfitrión elegir entre turnos del juego base y jugadores emparejados. Conservar los turnos base en las partidas existentes. Cubrir ambas opciones con y sin expansiones y actualizar los manuales.

## Fase IX — Estabilización, pulido y publicación

- [ ] **Hito 13 — Robustez multijugador** (reconexiones en cualquier fase, idempotencia, revisiones, rate limiting, caducidad, migraciones de estado).
  - Piloto de bots en preview. Admite partidas mixtas y usa las revisiones, proyecciones privadas y alarmas del servidor. La fuerza de juego queda por medir con partidas humanas.
- [ ] **Hito 14 — Pulido gráfico y experiencia de usuario** (ilustraciones y piezas 2.5D finales, animaciones, sonidos opcionales, chat sencillo, accesibilidad, rendimiento <300 KB gzip / ~60 FPS / 1366×768).
  - HUD táctil de partida en vertical y horizontal, con controles contextuales, mano privada bajo demanda y adaptación a las áreas seguras del navegador.
  - Encuadre móvil sin recorte lateral, paneles de comercio con desplazamiento interno y botón de turno adaptado a la fase.
  - [Grabador de trazas de rendimiento](PERFORMANCE-TRACE.md) en preview, con exportación local para diagnosticar cadencia y tirones.
- [ ] **Hito 27 — Validación final**. Batería completa para 3–6 jugadores, expansiones separadas y combinadas, auditoría de seguridad y pruebas de regresión.
- [ ] **Hito 15 — Publicación de la primera versión estable**. Despliegue y etiqueta de versión tras la validación final.
