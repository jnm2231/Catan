# Prueba de vista previa

Este commit comprueba que un cambio en `experimental` activa la vista previa de Cloudflare Workers sin modificar el código del juego ni la rama `main`.

## Herramientas de partida

Abra una partida como anfitrión en la vista previa y despliegue **Herramientas de prueba · Experimental** debajo de sus recursos.

- **Añadir a mi mano** transfiere entre 1 y 10 cartas de un tipo desde el banco a su mano, antes o después de tirar los dados y fuera de la colocación inicial. No crea cartas cuando el banco no tiene suficientes.
- **Construir gratis** anula el coste de sus caminos, poblados y ciudades. Mantiene turno, fase, posiciones válidas y número de piezas. No afecta al coste de cartas de desarrollo ni da ventajas al resto de jugadores.

Solo el anfitrión autenticado puede usarlas y el servidor las rechaza fuera del entorno `preview`.
