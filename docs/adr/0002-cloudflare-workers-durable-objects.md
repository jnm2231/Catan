# ADR 0002: Cloudflare Workers con Static Assets y Durable Objects SQLite

- **Estado**: Aceptada
- **Fecha**: 2026-12-06

## Contexto
Se necesita alojamiento 100 % gratuito para uso privado entre amigos, sin que el anfitrión actúe como servidor, con persistencia ante hibernación y autoridad única en servidor.

## Decisión
- Desplegar un único Cloudflare Worker que sirva el frontend como **Static Assets** (sin coste ni límite de peticiones estáticas) y enrute `/api/*` y `/ws/*` a un Durable Object `GameRoom` por sala.
- Utilizar **Durable Objects respaldados por SQLite** (`ctx.storage.sql`), disponibles en el plan gratuito de Cloudflare Workers.
- Emplear **WebSocket Hibernation API** (Hito 2+) y **Alarms** para caducidad de salas abandonadas.

## Consecuencias
- Cero servicios externos, cero bases de datos adicionales y cero costes fijos.
- Sujeto a los límites diarios del plan gratuito (100.000 peticiones/día a Worker/DO, 13.000 GB-s/día, 5 GB SQLite por cuenta).
