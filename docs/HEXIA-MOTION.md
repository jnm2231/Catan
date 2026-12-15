# Hexia · Arrastre y zoom del tablero

Prueba local en la nube sobre `experimental` en `627d48cff756daaf8e0eff3fbe880fbeebacada4`. La referencia ya incluye los degradados laterales de escritorio y móvil horizontal. Se recuperó la copia local de trabajo, sin superponer el parche ni el bundle WIP.

## Cambio y decisión

`HexBoard.tsx` separa la superficie de entrada y el recorte fijo de la isla SVG. Se conservan el mar, las piezas, los destinos interactivos y el HUD. `useBoardCamera.ts` sigue calculando una sola cámara y traslada el SVG con una transformación CSS. Ajusta la posición del centro teniendo en cuenta el margen de cada borde. La proyección al viewport sigue usando la matriz de pantalla del SVG.

En un perfil exploratorio anterior sobre `ed517c7`, con 60 movimientos a 3×, el navegador pasó de pintar el tablero 60 veces a ninguna durante el arrastre al separar la isla. Por sí sola, la separación podía aumentar la rasterización y las pausas. Con `will-change` durante el gesto, una pinza lenta de 1× a 4× mostró borrosidad que una captura estática tras soltar ocultaba. Se descartó esa variante.

La versión de cierre permite al navegador reutilizar la superficie durante el gesto. Al apoyar el segundo dedo se dimensiona el SVG para el máximo zoom y se compensa el tamaño en la transformación. Se retiran esa escala interna y la indicación al navegador al soltar el último dedo, cancelar o recentrar. El tamaño lógico de la superficie puede alcanzar 16 veces el área original durante la pinza. El uso real de memoria depende del navegador y queda pendiente medirlo en teléfono.

Después de una pinza, Chromium omitía a veces el clic de compatibilidad incluso cuando el cruce correcto recibía los dos eventos de puntero. Se reprodujo también en la base inicial. `BoardTargets.tsx` abre la previsualización al soltar un toque primario registrado y sin arrastre. Se consume su posible clic posterior. Confirmar sigue siendo una acción separada.

## Protocolo y límites

El ensayo optativo está en `tests/e2e/board-motion.spec.ts`. Compilar con `pnpm build`, servir cada cliente con el Worker local de preview en el puerto 8787 y usar el mismo archivo de prueba en ambos casos. Ejecutar desde la raíz con el servidor ya iniciado.

```sh
HEXIA_E2E_PREVIEW=1 HEXIA_MOTION_BENCHMARK=1 HEXIA_MOTION_CPU=4 HEXIA_MOTION_CYCLES=2 pnpm exec playwright test board-motion.spec.ts --workers=1
```

Chromium 158.0.8127.0 sin interfaz, ANGLE con SwiftShader, CPU ralentizada ×4 por CDP, 414 × 780 y DPR 60/23. En la nube se usaron `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader` exclusivamente con el juego local. La emulación gráfica por software puede amplificar las diferencias. Una pasada por variante en la base actual, sin grabador ni perfilador simultáneo. Las seis trazas privadas de la auditoría no forman parte de la comparación.

Sala con anfitrión y tres o cinco bots, orden fijo, semilla `hexia-motion-01`. Se permanece en el primer poblado y se comprueba que no cambia la revisión. Se verifica el desplazamiento real de 76 px y el error de anclaje de la pinza inferior a 1 px CSS. Tras calentar 60 movimientos y esperar 350 ms se miden otros 120 movimientos, arrastre sinusoidal de ±76 px o pinza de 2× a 3,6× y vuelta. CDP espera cada envío. El número de callbacks y la duración pueden diferir aunque se envíen los mismos movimientos.

Se usan marcas de requestAnimationFrame hasta 250 ms después de soltar, incluyendo el intervalo que cruza el límite. La prueba rechaza la ocultación de la página. P95 y P99 por rango más próximo, jank relativo desde 1,5 veces el P20 y umbral fijo de 25 ms frente al objetivo de 16,67 ms. Racha es la suma máxima consecutiva de intervalos ≥25 ms. La columna «Al soltar» indica pausas ≥50 ms y máximo en el segundo posterior. Esta ventana se solapa con la anterior. Tiempos en ms salvo la duración. Los callbacks no miden presentación física ni acreditan 60 FPS sostenidos.

| Plazas | Gesto | Versión | N | P95 | P99 | Jank | ≥25 ms | ≥50 ms | Máx. | Racha | Al soltar | Duración (s) |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 4 | Arrastre 1× | Antes | 176 | 16,7 | 16,8 | 0 | 0 (0,00 %) | 0 | 16,8 | 0,0 | 0 / 16,8 | 2,93 |
| 4 | Arrastre 1× | Después | 141 | 16,7 | 16,8 | 0 | 0 (0,00 %) | 0 | 16,8 | 0,0 | 0 / 16,8 | 2,35 |
| 4 | Arrastre 3× | Antes | 193 | 400,0 | 500,0 | 39 | 39 (20,21 %) | 37 | 583,4 | 583,4 | 0 / 16,8 | 15,97 |
| 4 | Arrastre 3× | Después | 141 | 16,8 | 16,8 | 0 | 0 (0,00 %) | 0 | 16,8 | 0,0 | 0 / 16,8 | 2,35 |
| 4 | Pinza | Antes | 214 | 299,9 | 333,3 | 46 | 46 (21,50 %) | 38 | 416,6 | 450,0 | 0 / 16,8 | 13,77 |
| 4 | Pinza | Después | 152 | 16,8 | 33,4 | 2 | 2 (1,32 %) | 0 | 33,4 | 33,4 | 0 / 33,4 | 2,57 |
| 6 | Arrastre 1× | Antes | 201 | 16,8 | 316,6 | 6 | 6 (2,99 %) | 5 | 383,4 | 383,4 | 1 / 383,4 | 4,73 |
| 6 | Arrastre 1× | Después | 143 | 16,7 | 16,8 | 1 | 1 (0,70 %) | 1 | 83,3 | 83,3 | 0 / 16,8 | 2,45 |
| 6 | Arrastre 3× | Antes | 204 | 366,6 | 416,6 | 38 | 38 (18,63 %) | 35 | 433,3 | 433,3 | 0 / 16,8 | 14,88 |
| 6 | Arrastre 3× | Después | 141 | 16,7 | 16,8 | 0 | 0 (0,00 %) | 0 | 16,8 | 0,0 | 0 / 16,8 | 2,35 |
| 6 | Pinza | Antes | 240 | 283,5 | 466,6 | 51 | 51 (21,25 %) | 40 | 583,3 | 583,3 | 0 / 16,8 | 14,97 |
| 6 | Pinza | Después | 140 | 16,7 | 16,7 | 0 | 0 (0,00 %) | 0 | 16,8 | 0,0 | 1 / 66,7 | 2,33 |

**El arrastre ampliado fue el cambio más claro.** Pasó de 39/193 y 38/204 intervalos largos a 0/141 en cada mesa. El P99 pasó de 500,0 y 416,6 ms a 16,8 ms. La pinza pasó de 46/214 y 51/240 a 2/152 y 0/140. La caída supera el 30 % previsto en las cuatro combinaciones ampliadas. A 1× se mantuvo el P99 de cuatro plazas y mejoró el de seis, aunque hubo una pausa de 83,3 ms en esta última. En cuatro plazas el P99 de pinza sigue por encima del objetivo de 20 ms y el porcentaje de largos supera el 0,5 %.

En seis plazas apareció una pausa de 66,7 ms durante el segundo posterior a la pinza, fuera de la ventana principal de 250 ms. En la única repetición de seis plazas el máximo en el segundo posterior fue 16,8 ms para los tres gestos. Hubo un intervalo de 33,3 ms durante el arrastre ampliado (1/142) y otro en la pinza (1/143). El P99 fue de 16,8 ms en los tres escenarios. No hay base suficiente para atribuir la pausa aislada al cambio de resolución ni para garantizar que no se repita.

## Calidad durante la pinza

Se inspeccionó por separado la salida de Chromium con `Page.startScreencast`, sin forzar capturas durante el gesto. La pinza progresó en 45 movimientos de 30 a 120 px de radio con los dos contactos mantenidos a 2×, 3× y 4× durante 800 ms. Se comparó con el mismo encuadre a los 200 ms y 1,5 s de soltar. La diferencia máxima observada en traslación de la matriz de pantalla al soltar fue inferior a 0,024 px CSS. La diferencia de escala fue inferior a 0,000066.

Como indicador de detalle se sumaron las medias de las segundas diferencias absolutas horizontales y verticales de luminancia de 8 bits en la franja jugable. Se compara cada mesa consigo misma, a igual zoom de 4×. En cuatro plazas el valor con los dedos apoyados fue 8,30 frente a 8,83 a los 1,5 s. En seis plazas fue 9,48 frente a 11,50. En el prototipo borroso anterior los valores con contacto eran 2,56 y 2,92. En la versión de cierre se distinguen los detalles de la isla durante la pinza. Hay cierta suavidad residual, especialmente con seis plazas. Esta medida responde también al antialiasing y al muestreo de la imagen. No acredita identidad de píxeles ni evalúa cada instante del movimiento.

## Comprobaciones y decisión de entrega

- Pasaron lint, tipos, comprobación TypeScript de E2E, 159 pruebas unitarias en 43 archivos y compilación con ensayo local del Worker.
- Pasaron 15 pruebas de navegador sobre la vista previa local, con tablero, preparación, animaciones, menú, distribución, móvil y trazas. Se comprobó la máscara al rotar, el recentrado, la cancelación y que tras la pinza y el arrastre a 3× se selecciona el cruce tocado sin construir. La confirmación sigue siendo explícita.
- Firefox 159 en Linux, seis plazas, ratón y rueda, 120 entradas por gesto. Pasaron enfoque, teclado, proyección y recentrado. En 414 × 780 el P99 de arrastre a 3× y rueda fue 17,24 y 17,34 ms, con 0/145 y 1/142 intervalos ≥25 ms. En 1366 × 768 fue 49,78 y 50,50 ms, con 23/141 y 29/143 intervalos ≥25 ms. Es un control funcional de la versión final sin comparación con la base ni emulación de pinza en Firefox.

Se conserva el cambio como candidato para experimental por la reducción de tirones en los dos tamaños de mesa y la preservación del detalle frente al prototipo. Antes de dar por cerrado el rendimiento en móvil físico, comprobar sobre todo la memoria al iniciar la pinza, la legibilidad durante el gesto y el segundo posterior a soltar en una mesa de seis. La prueba local no cuantifica el margen de GPU real ni garantiza el objetivo de fluidez en todos los dispositivos.
