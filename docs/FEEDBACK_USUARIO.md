Aqui iré poniendo algunos de los problemas y consideraciones que he tenido mientras he jugado el juego. Podré adjuntar capturas, que se encontrarán en la carpeta user_screenshots, dentro de la carepta de docs.

Bugs:
-En la colocación inicial, al colocarl el segundo camino, se queda el cirulo amarillo para el resto de la partida. Ver imagen BugColocaciónInicial
-Al hacer zoom o desplazar minimamente la pantalla, aparecen unas bandas oscuras bordeando el tablero. No se si es bug o es a propósito, pero creo que queda mejor sin esas bandas, que esté como está justo cuando empiezas la partida, sin bandas oscuras. Ver imagen bandasoscuras
-Creo que cuando juegas en una partida de hasta 6 personas, no deja poner 5 bots, tan solo deja hasta 4

Mejoras:
-Se debe poder ver cuantas cartas de desarrollo tiene cada jugador, y cuantos caballeros ha jugado.
-El ritmo de la partida con bots es correcto, sin embargo, es un poco dificil saber que le toca a cada uno y quien le roba a quien con el ladrón. Los items se reparten demasiado rápido quizas, se podría hacer que aparecieran algo más lento para poder mejor a quien le ha tocado cada cosa, o que antes de repartirse permanezcan unos segundos sobre la casilla y tengan el fondo o el borde del color del jugador al que le ha tocado quizás.
-Esto va pensado a raiz del texto que aparece cuando pones mas de 4 jugadores (Tablero ampliado de 30 losetas con los turnos del juego base.), pero creo que es buena idea aplicarlo a partir de ahora para todo el proyecto: Jerarquía de movimiento en la interfaz de Hexia
    1. Evita mover lo que ya está visible si no hace falta. Si un elemento nuevo cabe en el espacio libre encima o debajo, úsalo sin desplazar el tablero ni los controles. Si es un desplegable, ábrelo sobre la interfaz siempre que no tape una acción importante.
    2. Anima la aparición del texto, no su posición. Cuando aparezca un aviso, una etiqueta o una explicación, haz que entre con un fundido corto y discreto (fade-in). Si puede aparecer en un hueco ya reservado, que no cambie el tamaño del panel.
    3. Si recolocar elementos es inevitable, anima el desplazamiento. Los controles existentes deben moverse suavemente desde su posición anterior a la nueva, sin saltar de golpe. Aplica el mismo criterio al cerrar el panel o quitar el elemento. Procura que una acción que el jugador está a punto de pulsar no se le escape de debajo del dedo.
