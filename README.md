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
- **Hito 3 (Primer despliegue público gratuito)**: publicado en Cloudflare Workers Free (`https://hexia-catan.juannicolasmiro.workers.dev`) con HTTPS/WSS, Static Assets, SQLite Durable Objects, WebSocket Hibernation, observabilidad, TTL configurable y guía de despliegue paso a paso.
- **Hito 4 (Motor geométrico y tablero interactivo)**: grafo topológico axial canónico (losetas, vértices y aristas únicas sin duplicados), generación determinista de tableros base 3–4 jugadores (19 losetas, 54 vértices, 72 aristas, 9 puertos) y ampliados 5–6 jugadores (30 losetas, 80 vértices, 109 aristas, 11 puertos) en modos fijo, clásico y equilibrado, renderizado SVG por 6 capas con ilustraciones vectoriales originales, zoom, desplazamiento e inspector de vértices y aristas.
- **Hito 5 (Estado de partida y colocación inicial)**: máquina de estados autoritativa en servidor (`SETUP_FORWARD` → `SETUP_REVERSE` → `PRE_ROLL`), colocación reglamentaria en ida y vuelta de poblados y caminos iniciales, regla de distancia, conectividad, entrega automática de recursos iniciales en el 2.º poblado, piezas 2.5D, nuevos puertos ilustrados conectados a ambos vértices costeros, resaltado y previsualización de posiciones legales, historial de acciones y privacidad de mano por jugador (`PlayerView`).
- **Hito 6 (Turnos, dados y economía)**: gestión completa de turnos (`PRE_ROLL` → `MAIN` → siguiente jugador), tiradas autoritativas de 2d6 mediante RNG criptográfico en servidor, producción por losetas con poblados (1) y ciudades (2) respetando la regla oficial de escasez del banco, reserva finita del banco visible, privacidad de manos, historial de tiradas y resaltado temporal de hexágonos productores.
- **Hito 7 (Construcción y progresión)**: construcción ordinaria en fase `MAIN` de caminos (`1 Mad · 1 Arc`), poblados (`1 Mad · 1 Arc · 1 Lan · 1 Tri`) y ampliación a ciudad (`2 Tri · 3 Min`) con piezas 2.5D (`CityPiece25D`), validación estricta de conectividad (incluyendo bloqueo por poblados rivales), distancia y suministros (`15/5/4` devolviendo el poblado al ampliar a ciudad), puntos de victoria básicos, victoria al alcanzar el objetivo configurado (`FINISHED`) con banner de resultados y efectos de sonido Web Audio opcionales con control de silencio.
- **Hito 8 (Sistema de comercio)**: cálculo automático de ratios marítimos (`4:1` por defecto, `3:1` en puertos genéricos y `2:1` en puertos especializados conectados por poblado o ciudad), comercio instantáneo con el banco/puertos y ofertas atómicas entre jugadores (abiertas a todos o dirigidas, con aceptación, rechazo parcial o total y cancelación).
- **Hito 9 (Ladrón y descarte de recursos)**: activación completa al sacar `7`, descartes simultáneos a la mitad (redondeando abajo) para manos de más de 7 cartas, desplazamiento obligatorio del ladrón (respetando la regla opcional «ladrón amigable» del lobby) y robo aleatorio criptográfico de 1 carta a un rival adyacente.
- **Hito 10 (Cartas de desarrollo)**: mazo oficial de 25 cartas barajado y oculto en servidor (`14` Caballeros, `5` PV ocultos, `2` Construcción de Carreteras, `2` Año de la Abundancia, `2` Monopolio), compra (`1 Lan · 1 Tri · 1 Min`), restricción de 1 carta por turno y de no jugar cartas no-PV recién compradas.
- **Hito 11 (Bonificaciones y finalización reglamentaria)**: cálculo exacto de **Gran Ruta Comercial** (+2 PV, incluyendo ciclos, ramificaciones y cortes por poblados rivales), **Gran Ejército** (+2 PV desde 3 caballeros con relevo estricto), victoria reglamentaria exclusiva del jugador activo contando PV ocultos y tabla final detallada de puntuación.

### Expansiones implementadas
- Ninguna por el momento (el proyecto se construye de forma incremental; las futuras expansiones aparecen marcadas como «Próximamente» y deshabilitadas).

### Funcionalidades todavía no disponibles
- Reglas jugables específicas de 5–6 jugadores (Jugadores Emparejados 6.ª ed. / Fase Especial 5.ª ed., Hito 12).
- Pulido final y robustez avanzada v1.0 (Hitos 13–15) y expansiones Navegantes y Ciudades y Caballeros (Hitos 16–27).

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

### Hitos 9, 10 y 11 — Ladrón, cartas de desarrollo y bonificaciones (Juego base completo)

1. Arranca en local con `pnpm dev` (o despliega con `pnpm run deploy`) y abre [http://localhost:5173](http://localhost:5173) en **3 ventanas independientes** (`Alicia`, `Bruno` y `Clara`, usando normal, incógnito y otro perfil).
2. **Opciones de partida en el lobby**: si quieres probar el **ladrón amigable** (impide colocar el ladrón sobre jugadores con `<= 2` PV públicos cuando hay alternativa), activa la casilla antes de pulsar **Iniciar partida**.
3. **Ladrón y descartes simultáneos (tirada 7)**:
   - Al sacar un `7` en los dados, cualquier jugador con **más de 7 cartas** ve automáticamente el selector **Ladrón activo** para descartar la mitad de su mano simultáneamente.
   - Una vez completados los descartes, el jugador activo hace clic en otra loseta terrestre resaltada para mover al ladrón y, si hay rivales con cartas junto a esa loseta, elige a cuál robar **1 carta aleatoria**.
4. **Cartas de desarrollo (`Cartas de desarrollo`)**:
   - Con `1 Lan · 1 Tri · 1 Min` en fase principal pulsa **Comprar carta de desarrollo** (el mazo arranca en `25` y los rivales nunca ven qué carta has robado ni tus cartas de PV ocultos).
   - A partir del turno siguiente (máximo 1 por turno) podrás jugar **Caballero** (incluso antes de tirar los dados), **Construcción de Carreteras** (coloca hasta 2 caminos gratis directamente en el tablero), **Año de la Abundancia** (elige 2 recursos del banco) o **Monopolio** (recoge todas las cartas de un tipo de los rivales).
5. **Gran Ruta Comercial, Gran Ejército y victoria reglamentaria**:
   - En el panel **Jugadores** verás tus caballeros jugados (`C`) y longitud actual de ruta (`R`), así como las insignias **Ruta +2** (desde 5 caminos continuos; se recalcula si un rival corta tu ruta con un poblado) y **Ejército +2** (desde 3 caballeros).
   - Tu mano muestra tu puntuación secreta real (`PV ocultos` incluidos); al alcanzar el objetivo en tu turno activo, se revelan todas las cartas de PV y aparece la tabla final detallada con el desglose de puntos. *(Para publicar estos hitos en Cloudflare ejecuta `pnpm run deploy`).*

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
| `pnpm cf:login` | Abre el navegador para iniciar sesión en tu cuenta gratuita de Cloudflare. |
| `pnpm cf:whoami` | Comprueba con qué cuenta de Cloudflare has iniciado sesión. |
| `pnpm run deploy` | Compila todo el proyecto y lo despliega en Cloudflare Workers (alias: `pnpm cf:deploy`). |
| `pnpm cf:logs` | Muestra en directo los registros (*logs*) del servidor desplegado. |

---

## 5. Despliegue público gratuito en Cloudflare

Con esta guía puedes publicar **Hexia** en Internet de forma **100 % gratuita**, sin comprar ningún dominio y sin dejar tu ordenador encendido.

### 5.1. Qué son Workers y Durable Objects (explicado sencillo)
- **Cloudflare Workers**: es un servidor ligero que vive en la red de Cloudflare. Sirve la página web (archivos HTML/JS/CSS) y responde a peticiones de API.
- **Durable Objects con SQLite**: por cada sala de juego que creas, Cloudflare crea una pequeña «habitación» privada con su propia base de datos SQLite y conexiones WebSocket en tiempo real. Cuando nadie juega, la sala «duerme» (*hibernación*) sin gastar tiempo de cómputo ni borrarse.

### 5.2. Crear una cuenta gratuita y comprobar que es el plan gratuito
1. Entra en [https://dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up) y crea una cuenta con tu correo electrónico.
2. **No hace falta introducir tarjeta bancaria** ni contratar el plan de pago (*Workers Paid*): el plan **Workers Free** ya incluye tanto *Static Assets* como *Durable Objects con SQLite* y *WebSocket Hibernation*.
3. Para comprobarlo en el panel de Cloudflare: en el menú lateral entra en **Compute (Workers) → Plans** (o **Billing → Subscriptions**) y verifica que aparece **Workers Free**.

### 5.3. Límites vigentes del plan gratuito (Workers Free)
Para un grupo de amigos, los límites diarios son muy amplios y nunca generan cargos automáticos:

| Recurso | Límite del plan gratuito | Uso típico en Hexia |
|---|---|---|
| **Static Assets** (web) | **Gratis e ilimitado** | Cargar la página tiene coste 0. |
| **Peticiones a Worker y Durable Objects** | 100.000 / día | Crear/entrar en salas y mensajes WebSocket entrantes (los salientes y `ping`/`pong` no consumen peticiones de DO). |
| **Tiempo de cómputo (DO Duration)** | 13.000 GB-s / día | Con hibernación, estar en espera consume 0 GB-s. |
| **Almacenamiento SQLite** | 5 GB por cuenta (1 GB por sala) | Cada sala ocupa unos pocos KB y caduca automáticamente tras 2 horas sin actividad en el lobby. |
| **Lecturas / Escrituras SQLite** | 5 M lecturas / 100.000 escrituras al día | Suficiente para decenas de salas y partidas diarias. |

> **¿Qué pasa si algún día se supera la cuota gratuita?** No se te cobra nada: Cloudflare bloquea temporalmente las operaciones hasta que el contador diario se reinicia automáticamente a las **00:00 UTC**.

### 5.4. Paso a paso para desplegar por primera vez
1. **Inicia sesión desde la terminal** (Wrangler ya viene instalado dentro del proyecto, no necesitas instalarlo aparte):
   ```bash
   pnpm cf:login
   ```
   Se abrirá tu navegador para autorizar a Wrangler en tu cuenta de Cloudflare. Pulsa **Allow** y vuelve a la terminal.
2. **Comprueba la sesión**:
   ```bash
   pnpm cf:whoami
   ```
   Debe mostrar tu correo y tu Account ID.
3. **Configuración y variables de entorno**:
   - El proyecto ya incluye la configuración lista en `apps/worker/wrangler.jsonc` (`workers_dev: true`, `observability`, `APP_ENV: "production"` y `LOBBY_TTL_MINUTES: "120"`).
   - Esta aplicación no requiere secretos ni claves privadas externas para funcionar.
   - La primera vez que despliegas, Cloudflare aplica automáticamente la migración `v1` para habilitar SQLite en `GameRoom` (no tienes que crear tablas manualmente).
4. **Compila y despliega**:
   ```bash
   pnpm run deploy
   ```
   *(También puedes usar `pnpm cf:deploy`. Nota: no uses `pnpm deploy` sin `run`, porque `deploy` sin `run` es un comando interno de `pnpm`).*
5. **Obtén tu URL pública y compártela**:
   - Al terminar, Wrangler imprimirá una dirección del tipo `https://hexia-catan.<tu-subdominio>.workers.dev`.
   - Comparte esa URL directamente con tus amigos (incluso desde móviles o redes distintas). Todas las comunicaciones usan **HTTPS** y **WSS** automáticos.
6. **Verifica que funciona**:
   - Abre `https://hexia-catan.<tu-subdominio>.workers.dev/api/health` en el navegador; debe responder JSON con `"status": "ok"` y `"environment": "production"`.
   - Abre la URL principal en dos dispositivos o redes distintas, crea una sala en uno, únete desde el otro y comprueba el indicador **En vivo** y la sincronización de colores y estado **Listo**.

### 5.5. Consultar registros, actualizar, revertir o eliminar el despliegue
- **Ver registros (*logs*) en tiempo real**:
  ```bash
  pnpm cf:logs
  ```
  También puedes consultarlos en el panel de Cloudflare en **Workers & Pages → hexia-catan → Logs / Observability**.
- **Actualizar una versión ya desplegada**:
  ```bash
  git pull
  pnpm install
  pnpm run deploy
  ```
- **Recuperar una versión anterior (*rollback*)**:
  1. Lista las versiones recientes:
     ```bash
     pnpm --filter @catan/worker exec wrangler deployments list
     ```
  2. Revierte a la versión anterior:
     ```bash
     pnpm --filter @catan/worker exec wrangler rollback
     ```
- **Detener o eliminar por completo el despliegue**:
  ```bash
  pnpm --filter @catan/worker exec wrangler delete
  ```
  *(Esto elimina el Worker y sus Durable Objects asociados de tu cuenta de Cloudflare).*

---

## 6. Mantenimiento, actualización y errores habituales

### Identificar la versión instalada
En la terminal, ejecuta `git log -1 --oneline` o consulta el archivo `CHANGELOG.md` y el campo `"version"` de `package.json`.

### Ejecutar todas las comprobaciones antes de desplegar
```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

### Conservación y limpieza de salas
- Las salas en lobby caducan y se eliminan automáticamente tras **120 minutos** sin actividad (configurable con `LOBBY_TTL_MINUTES` en `apps/worker/wrangler.jsonc`) mediante Cloudflare Durable Object Alarms.
- **Al actualizar el Worker con `pnpm run deploy`**, los datos SQLite de las salas activas se conservan salvo que cambie el esquema de forma incompatible o se borre el Worker.

### Errores habituales
- **«pnpm no se reconoce como comando»**: cierra y vuelve a abrir la terminal tras ejecutar `npm install -g pnpm`.
- **«Error conectando con el servidor» en desarrollo**: asegúrate de haber iniciado el proyecto con `pnpm dev` (que arranca tanto el cliente como el Worker en el puerto `8787`) y no solo `vite`.
- **Fallo en `pnpm test:e2e` por falta de navegador**: ejecuta `pnpm exec playwright install chromium` y compila primero con `pnpm build`.
- **Error de autenticación al ejecutar `pnpm run deploy`**: ejecuta `pnpm cf:login` y asegúrate de completar el permiso en el navegador.
- **Aviso de subdominio `workers.dev` en el primer despliegue**: si es tu primera vez usando Cloudflare Workers, Wrangler te pedirá elegir un subdominio gratuito `<nombre>.workers.dev` o activarlo en **Workers & Pages** del panel de Cloudflare.
