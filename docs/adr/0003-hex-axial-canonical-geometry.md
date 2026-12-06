# ADR 0003: Geometría Hexagonal Axial con Identificadores Canónicos

- **Estado**: Aceptada
- **Fecha**: 2026-12-06

## Contexto
El tablero debe soportar juego base, tablero ampliado 5–6 jugadores, islas separadas, losetas marítimas, costas irregulares y desacoplamiento total respecto a coordenadas de pantalla SVG.

## Decisión
- Usar coordenadas axiales `(q, r)` con orientación *pointy-top*.
- Identificadores canónicos únicos:
  - Losetas: `H:<q>,<r>`
  - Vértices propios por celda: `V:<q>,<r>:N` y `V:<q>,<r>:S`
  - Aristas propias por celda: `E:<q>,<r>:NE`, `E:<q>,<r>:E`, `E:<q>,<r>:SE`

## Consecuencias
- Cada vértice y arista del plano infinito posee un único ID canónico aunque las losetas adyacentes sean agua o no existan.
- Cualquier algoritmo de rutas, adyacencia o distancia opera sin dependencias gráficas ni redondeos flotantes.
