---
name: tikz-editor
description: Crea figuras TikZ y pgfplots limpias, comprobadas y editables con el motor de TikZ Editor (90 símbolos de circuitos, puertas lógicas, máquinas, mecánica y óptica; repaso automático de solapes y cables sueltos; vista previa en PNG; archivo .tikzdoc para retocar con el ratón). Úsala siempre que haya que hacer, mejorar, corregir o convertir una figura, diagrama, esquema, circuito, montaje, diagrama de fuerzas, diagrama de flujo o gráfico para LaTeX, aunque no se nombre TikZ, y también para pasar circuitikz a TikZ normal o abrir una figura en TikZ Editor.
---

# Figuras con TikZ Editor

Escribir TikZ a ciegas falla casi siempre en lo mismo: textos encimados, cables que no llegan, símbolos dibujados a mano que
no parecen lo que son. Esta skill lo evita con un programa que **limpia** el código, lo **repasa**, lo **compila** y deja una
imagen para que la mires antes de entregar.

El programa es `scripts/tikzfig.js`, en la carpeta de esta skill. Necesita Node 18 o posterior. Para la imagen usa el LaTeX
del equipo (`pdflatex` y `pdftoppm`); sin LaTeX, lo demás funciona igual. No usa la red. Si `node --version` falla o no
puedes ejecutar órdenes, sigue «Sin el programa».

```bash
node "<carpeta de la skill>/scripts/tikzfig.js" symbols diodo        # busca símbolos (sin palabras: todos)
node "<carpeta de la skill>/scripts/tikzfig.js" build figura.tikz    # crea figura_fig.tikz, .tex, .tikzdoc, .pdf y .png
```

## Cómo trabajar

1. **Planea en una cuadrícula.** Antes de escribir, decide qué se quiere contar y dónde va cada pieza, en múltiplos de
   0,5 cm. Los terminales de los símbolos caen en múltiplos de 0,25, así que los cables salen rectos solos.
2. **Busca los símbolos** con `symbols`. Da su nombre, su tamaño y dónde está cada terminal. No los dibujes a mano si existen.
3. **Escribe** `figura.tikz` con lo que admite el motor (abajo y en `referencia.md`).
4. **Ejecuta `build`** y atiende el informe:
   - `REVISAR`: solapes, líneas sobre textos, cables cortos y terminales sueltos. Corrígelos, salvo que sean intencionados
     (una entrada libre, por ejemplo). Las medidas de los textos son aproximadas.
   - `SIN CONVERTIR`: esa orden se conserva y se compila, pero no se podrá editar en la app. Reescríbela si hay forma simple.
   - `APROXIMADO`: la app dibuja algo parecido, no igual. Comprueba que no cambia el sentido.
5. **Mira el PNG.** Es el paso que más mejora el resultado: el informe no juzga la composición, los ejes de pgfplots ni si la
   figura se entiende. Si algo se ve mal, corrige `figura.tikz` y repite.
6. **Entrega** el contenido de `_fig.tikz` (listo para pegar; sus primeras líneas dicen qué paquetes necesita) y di que el
   `.tikzdoc` se abre en TikZ Editor para retocarlo con el ratón. Menciona lo que haya quedado sin convertir.

Si ya hay una figura (TikZ o circuitikz), pásala directamente por `build`: el informe dice qué falla y sale ya convertida.

## Símbolos

`\pic[opciones] (Nombre) at (x,y) {id};` No hay que definir nada: `build` añade la definición. Los terminales son coordenadas
`(Nombre-terminal)`.

```latex
\begin{tikzpicture}[thick]
  \pic (R) at (1,2) {resistencia} node[above] at (1,2.25) {$R$};
  \pic[rotate=-90] (C) at (3,1) {condensador} node[right] at (3.5,1) {$C$};
  \pic[rotate=-90] (V) at (0,1) {fuente_tension} node[left] at (-0.5,1) {$V$};
  \draw (R-b) -| (C-a);
  \draw (C-b) |- (V-b);
\end{tikzpicture}
```

- Los de dos terminales miden 2 cm: `a` en (-1,0) y `b` en (1,0). Colócalos con el centro a 1 cm de cada extremo.
- Con `rotate=-90`, `a` queda arriba y `b` abajo; con `rotate=90`, al revés. El + de `fuente_tension`, `bateria` y `pila` está
  en `a`.
- La etiqueta va como `node` tras el símbolo, en el borde de su caja (centro ± mitad del tamaño), para que siga con él.
- Refleja con `xscale=-1`; cambia el tamaño con `scale`. Marca con `\fill (x,y) circle (1.5pt);` los cruces que sí se unen.

## Sin el programa

En un chat sin terminal, o sin Node, se trabaja igual pero la comprobación la haces tú:

1. Busca los símbolos en `simbolos.md`: trae el nombre, los terminales y la definición de los 90.
2. Copia **tal cual** la definición de cada símbolo que uses en las opciones de `tikzpicture`. Sin ella, LaTeX no lo conoce.
3. Repasa las coordenadas: cada cable acaba en un terminal, ningún texto cae sobre un trazo o sobre otro texto y las
   etiquetas quedan fuera de la caja del símbolo. Si hay LaTeX, compila y mira la imagen.
4. Entrega el código con sus paquetes en un comentario (`% \usepackage{tikz}`) y di que **no** has podido comprobarlo, si es
   el caso. No inventes el informe ni el `.tikzdoc`: el usuario lo obtiene en TikZ Editor con **Importar…**.

```latex
% \usepackage{tikz}
\begin{tikzpicture}[thick,
  resistencia/.pic={...copiado de simbolos.md...}]
  \pic (R) at (1,0) {resistencia} node[above] at (1,0.25) {$R$};
\end{tikzpicture}
```

## Que la figura sea buena

- **Una idea por figura.** Quita lo que no ayude a entenderla.
- **Ancho de 6 a 12 cm.** Para encoger usa `--scale`, que no toca las letras; `scale` o `\resizebox` las hacen ilegibles.
- **Alinea.** Columnas y filas comunes, separaciones iguales, cables solo horizontales y verticales (`-|`, `|-`).
- **Etiquetas fuera del trazo**, siempre al mismo lado y con hueco. Magnitudes en `$...$`, unidades en `\mathrm`.
- **Poco color y con sentido:** dos o tres tonos (`blue!80!black`, `red!80!black`) y rellenos claros (`blue!10`). Tiene que
  entenderse también en blanco y negro.
- **Jerarquía de grosor:** lo principal `thick` o `very thick`, las cotas y auxiliares `thin` o `dashed`.
- **Estilos con nombre** (`caja/.style={draw, thick, fill=blue!10}`) en lugar de repetir opciones.
- **Física correcta:** fuerzas desde el punto donde actúan, normales perpendiculares, longitudes en proporción. El programa no
  lo comprueba.
- **Gráficos con pgfplots,** no con `plot`: ejes con nombre y unidad, `samples` suficientes y leyenda sin tapar datos.

## Más detalle

- `referencia.md`: qué órdenes admite el motor, cuáles no y con qué sustituirlas. Léelo si algo sale `SIN CONVERTIR` o si vas a
  usar nodos relativos, bucles, circuitikz, pgfplots o 3D.
- `simbolos.md`: los 90 símbolos con su definición. Solo hace falta sin el programa; es largo, busca en él.
- `ejemplos/`: `amplificador`, `semisumador`, `plano` (fuerzas) y `grafico`. Parte del más parecido.
