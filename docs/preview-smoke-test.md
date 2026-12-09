# Prueba de vista previa

Este commit comprueba que un cambio en `experimental` activa la vista previa de Cloudflare Workers sin modificar el código del juego ni la rama `main`.

## Herramientas de partida

Abra una partida como anfitrión en la vista previa y despliegue **Herramientas de prueba · Experimental** debajo de sus recursos.

- **Añadir a mi mano** transfiere entre 1 y 10 cartas de un tipo desde el banco a su mano, antes o después de tirar los dados y fuera de la colocación inicial. No crea cartas cuando el banco no tiene suficientes.
- **Construir gratis** anula el coste de sus caminos, poblados y ciudades. Mantiene turno, fase, posiciones válidas y número de piezas. No afecta al coste de cartas de desarrollo ni da ventajas al resto de jugadores.

Solo el anfitrión autenticado puede usarlas y el servidor las rechaza fuera del entorno `preview`.

## Cartas de Gran Ruta y Gran Ejército

Al conseguir uno de estos premios, el titular ve su carta cuadrada en la esquina superior izquierda del tablero. Los rivales ven el premio junto al nombre de su titular en la franja pública de jugadores. La carta desaparece del tablero de un jugador si deja de tener el premio. Las cartas no capturan clics ni cambian las reglas de puntuación.
