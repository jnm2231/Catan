# Requisitos del Proyecto (`REQUIREMENTS.md`)

## 1. Objetivo

Aplicación web multijugador por turnos inspirada en el juego de mesa Catán, orientada inicialmente al uso privado entre amigos, con identidad visual y recursos gráficos propios (**Hexia**).

## 2. Alcance progresivo

1. Juego base de 3–4 jugadores.
2. Mesa ampliada de 5–6 jugadores con turnos del juego base.
3. Horizontes para 3–6 jugadores, con Continente visible, 2–5 islas y extensión marítima configurables o aleatorias. Los manuales ilustrados de cada ampliación se abren al crear la partida.
4. Dominios para 3–6 jugadores.
5. Combinación de expansiones compatibles.
6. Panel avanzado con previsualización del mapa, Archipiélago, generación libre, niebla de exploración y elección entre turnos base y emparejados para 5–6 jugadores.

## 3. Requisitos funcionales

- **Acceso sin fricción**: sin registro, instalación ni creación de cuentas.
- **Flujo de sala**: crear partida o entrar por código/enlace directo, introducir nombre, elegir color y disponibilidad, iniciar partida.
- **Persistencia de sesión**: token de sesión por jugador para recuperar su posición tras recargas o caídas temporales.
- **Independencia del anfitrión**: el anfitrión no aloja la partida; su desconexión no destruye la sala.
- **Configuración versionada**: número de jugadores (3–6), expansiones activadas (ocultando las no implementadas), escenario, generación fija/clásica/equilibrada, semilla opcional, puntos de victoria, orden inicial, temporizador opcional y variantes de reglas.
- **Autoridad del servidor**: tiradas, barajados, validación de legalidad, persistencia y filtrado de información privada ejecutados exclusivamente en el servidor.

## 4. Requisitos no funcionales

- **Estética y UX**: paleta natural y cálida, océano profundo, terrenos vectoriales originales, piezas 2.5D, accesibilidad cromática mediante formas/patrones y opción de reducción de movimiento.
- **Rendimiento objetivo**:
  - Carga JavaScript inicial inferior a 300 KB comprimidos (gzip), cuando sea viable.
  - Zoom y desplazamiento cercanos a 60 FPS en equipos modestos.
  - Interfaz completamente usable en resoluciones desde `1366 × 768`.
  - Sin sondeo continuo (*polling*), sin bucles gráficos permanentes ni renderizados innecesarios.
- **Alojamiento gratuito**: operar íntegramente dentro del plan gratuito de Cloudflare Workers (Static Assets + Durable Objects con SQLite + WebSocket Hibernation API).
- **Calidad y pruebas**: pruebas unitarias con Vitest en todos los módulos y pruebas E2E con Playwright hasta con 6 contextos de navegador independientes.
