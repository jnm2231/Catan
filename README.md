# Hexia — Juego de mesa hexagonal multijugador web

Aplicación web multijugador por turnos inspirada en el juego de mesa Catán, diseñada para jugar en privado con amigos desde el navegador sin necesidad de registrarse ni instalar programas especiales.

---

## 1. Introducción

### ¿Qué es este proyecto?
**Hexia** es un juego web de estrategia por turnos en tablero hexagonal con identidad visual propia. El servidor valida todas las acciones para evitar trampas y conserva la partida aunque los jugadores recarguen la página o pierdan momentáneamente la conexión.

### Funcionalidades disponibles actualmente
- **Hito 0 (Base técnica)**: monorepo en TypeScript estricto, paquetes base de geometría hexagonal, protocolo validado con Zod, motor determinista inicial, cliente React + Vite y servidor en Cloudflare Workers con Durable Objects (SQLite).
- **Hito 1 (Pantalla principal y salas)**: creación de salas privadas con código único de 6 caracteres, entrada mediante código o enlace directo de invitación, validación de nombres y sesiones persistentes por sala.
- **Hito 2 (Lobby multijugador completo)**: sincronización en tiempo real por WebSocket (Hibernation API) para hasta 6 jugadores, selector de 6 colores únicos con formas geométricas accesibles, estado «Listo», presencia en línea/desconectado, configuración de partida en el anfitrión (jugadores, generación de tablero, semilla, puntos de victoria, temporizador, ladrón amigable y reglas modernas/clásicas de 5–6 jugadores), expulsión, transferencia de anfitrión, salida voluntaria y reconexión automática.

### Expansiones implementadas
- Ninguna por el momento (el proyecto se construye de forma incremental; las futuras expansiones aparecen marcadas como «Próximamente» y deshabilitadas).

### Funcionalidades todavía no disponibles
- Despliegue público en Cloudflare (Hito 3).
- Tablero interactivo, colocación inicial, dados, recursos, comercio, ladrón y cartas de desarrollo (Hitos 4–11).
- Reglas jugables de 5–6 jugadores y expansiones Navegantes y Ciudades y Caballeros (Hitos 12–27).

---

## 2. Instalación de herramientas (desde cero)

Esta guía está pensada para personas sin experiencia previa con programación ni terminal.

### 2.1. Cómo abrir una terminal
- **Windows**: pulsa la tecla **Windows**, escribe `PowerShell` o `Terminal` y pulsa **Enter**.
- **macOS**: pulsa `Cmd + Espacio`, escribe `Terminal` y pulsa **Enter**.
- **Linux**: abre la aplicación **Terminal** desde el menú de aplicaciones (o pulsa `Ctrl + Alt + T`).

### 2.2. Instalar Git
**Git** es la herramienta que descarga y gestiona las versiones del código del proyecto.
- **Windows**: descarga el instalador oficial desde [https://git-scm.com/download/win](https://git-scm.com/download/win) e instálalo pulsando «Next» en las opciones por defecto.
- **macOS**: ejecuta `xcode-select --install` en la terminal (o instala desde [https://git-scm.com/download/mac](https://git-scm.com/download/mac)).
- **Linux (Ubuntu/Debian)**: ejecuta `sudo apt update && sudo apt install -y git`.

### 2.3. Instalar Node.js
**Node.js** permite ejecutar el proyecto y las herramientas web en tu ordenador. Se recomienda la versión **22 LTS o superior**.
- **Windows / macOS**: descarga el instalador **LTS** desde [https://nodejs.org/](https://nodejs.org/) e instálalo con las opciones por defecto.
- **Linux (Ubuntu/Debian)**: sigue las instrucciones oficiales de NodeSource o instala Node 22+ desde [https://nodejs.org/](https://nodejs.org/).

### 2.4. Instalar pnpm
**pnpm** es el gestor de paquetes que descarga las librerías del proyecto. Con Node.js instalado, ejecuta en la terminal:

```bash
npm install -g pnpm
```

### 2.5. Comprobar que todo está instalado
Cierra la terminal, vuelve a abrirla y ejecuta estos tres comandos:

```bash
git --version
node -v
pnpm -v
```

Si los tres muestran un número de versión sin errores (Node `v22` o superior), todo está listo.

### 2.6. Descargar el proyecto e instalar dependencias
En la terminal, ve a la carpeta donde quieras guardar el proyecto (por ejemplo `Documentos`) y ejecuta:

```bash
git clone https://github.com/jnm2231/Catan.git
cd Catan
pnpm install
```

> **Nota para pruebas automáticas de navegador (opcional):** si quieres ejecutar las pruebas multijugador con Playwright (`pnpm test:e2e`), descarga el navegador de pruebas una sola vez con:
> ```bash
> pnpm exec playwright install chromium
> ```

---

## 3. Ejecución local

### 3.1. Iniciar el proyecto (cliente y servidor a la vez)
Desde la carpeta del proyecto (`Catan`), ejecuta un único comando:

```bash
pnpm dev
```

Este comando arranca automáticamente:
- El servidor local de Cloudflare Workers (`http://127.0.0.1:8787`).
- La interfaz web de React con Vite (`http://localhost:5173`).

### 3.2. Abrir la aplicación y probar con varios jugadores
1. Abre tu navegador y entra en [http://localhost:5173](http://localhost:5173).
2. Escribe tu nombre (por ejemplo, `Alicia`) y pulsa **Crear nueva partida**.
3. Copia el **código de sala** (6 caracteres) o el **enlace directo de invitación**.
4. Para simular otros jugadores en el mismo ordenador, abre una **ventana de incógnito**, **otro navegador** o **otro perfil de navegador**, entra en `http://localhost:5173` (o pega el enlace directo), escribe otro nombre (por ejemplo, `Bruno`) y entra en la sala.
5. Si recargas la página (`F5`) o cierras y vuelves a abrir el enlace en la misma ventana/perfil, tu sesión en esa sala se recuperará automáticamente.

---

## Cómo probar lo nuevo

> *Esta sección se actualiza en cada hito para probar funcionalmente las novedades de la versión más reciente.*

### Hito 2 — Lobby multijugador en tiempo real (hasta 6 jugadores)

1. Arranca el proyecto con `pnpm dev` y abre una ventana normal (`Ventana A`) en [http://localhost:5173](http://localhost:5173).
2. **Crear sala para 6 jugadores**: escribe `Alicia`, selecciona **6 jugadores** en «Capacidad de la sala» y pulsa **Crear nueva partida**. Comprueba que el indicador superior junto al título muestra **En vivo**.
3. **Unión en tiempo real**: abre una o varias ventanas privadas/incógnito u otros perfiles (`Ventana B`, `Ventana C`, hasta 6 jugadores) y entra mediante el **código de sala** o el **enlace de invitación**. Verás aparecer a cada jugador en la lista al instante sin recargar la página.
4. **Colores únicos y accesibles**: en `Ventana B`, pulsa un color disponible en el selector. Comprueba que incluye su forma geométrica y que en `Ventana A` ese color queda bloqueado indicando quién lo está usando.
5. **Estado «Listo»**: pulsa **Marcar como listo** en `Ventana B` y verifica que `Ventana A` actualiza el contador de listos y muestra la insignia **Listo** al momento.
6. **Configuración en el anfitrión**: en `Ventana A` (anfitrión), cambia **Puntos para la victoria** (por ejemplo a `12`), **Generación del tablero**, **Tiempo por turno** o las **Reglas para 5–6 jugadores**. Comprueba que `Ventana B` refleja los cambios al instante en modo solo lectura (deshabilitados para invitados).
7. **Resiliencia ante desconexión y recarga**:
   - Pulsa `F5` en `Ventana B`: debe reconectar automáticamente conservando su nombre, color y estado **Listo**.
   - Cierra la pestaña del anfitrión (`Ventana A`): en `Ventana B` la sala sigue funcionando y `Alicia` pasa a mostrarse como **Desconectado**. Vuelve a abrir el enlace `/room/CODIGO` en `Ventana A` y comprobarás que recupera su rol de anfitrión.
8. **Expulsión, transferencia de anfitrión y salida voluntaria**:
   - Desde el anfitrión (`Ventana A`), pulsa **Expulsar** en un invitado y comprueba que ese navegador vuelve al inicio con el aviso de expulsión.
   - Pulsa **Hacer anfitrión** sobre otro jugador (`Ventana B`) para comprobar que el panel de configuración pasa a estar habilitado para él.
   - Pulsa **Abandonar sala** en un jugador para verificar que desaparece de la lista del resto en tiempo real.

### 3.3. Acceder desde otros dispositivos de la misma red Wi-Fi
Si quieres probar desde un móvil u otro ordenador conectado a la misma red local:
1. Averigua la IP local de tu equipo:
   - **Windows**: ejecuta `ipconfig` y busca «Dirección IPv4» (por ejemplo `192.168.1.45`).
   - **macOS / Linux**: ejecuta `ip a` o `ifconfig`.
2. Como Vite escucha en red (`host: true`) y redirige `/api` al Worker local, abre desde el otro dispositivo `http://TU_IP_LOCAL:5173` (por ejemplo `http://192.168.1.45:5173`).
3. Si Windows pregunta por permisos de Firewall para Node.js, permite el acceso en redes privadas.

### 3.4. Detener y reiniciar el proyecto
- **Detener**: pulsa `Ctrl + C` en la terminal donde ejecutaste `pnpm dev` (y confirma `S` o `Y` si Windows pregunta).
- **Reiniciar**: vuelve a ejecutar `pnpm dev`.

---

## 4. Comandos disponibles

| Comando | Qué hace |
|---|---|
| `pnpm dev` | Inicia servidor local + cliente web en desarrollo. |
| `pnpm build` | Compila todos los paquetes, el cliente web y verifica el empaquetado del Worker. |
| `pnpm test` | Ejecuta las pruebas unitarias con Vitest. |
| `pnpm test:e2e` | Ejecuta las pruebas multijugador en navegador con Playwright (requiere `pnpm build` previo). |
| `pnpm lint` | Comprueba el estilo y reglas de código con ESLint. |
| `pnpm typecheck` | Comprueba los tipos estrictos de TypeScript en todo el proyecto. |

---

## 5. Despliegue en Cloudflare

La infraestructura y guía completa paso a paso de despliegue público gratuito en Cloudflare Workers + Durable Objects se completará y verificará en el **Hito 3** del roadmap.

---

## 6. Mantenimiento, actualización y errores habituales

### Actualizar el código
```bash
git pull
pnpm install
pnpm build
```

### Errores habituales
- **«pnpm no se reconoce como comando»**: cierra y vuelve a abrir la terminal tras ejecutar `npm install -g pnpm`.
- **«Error conectando con el servidor» en desarrollo**: asegúrate de haber iniciado el proyecto con `pnpm dev` (que arranca tanto el cliente como el Worker en el puerto `8787`) y no solo `vite`.
- **Fallo en `pnpm test:e2e` por falta de navegador**: ejecuta `pnpm exec playwright install chromium` y compila primero con `pnpm build`.
