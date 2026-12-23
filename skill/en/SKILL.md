---
name: tikz-editor
description: Creates clean, checked and editable TikZ and pgfplots figures with the TikZ Editor engine (90 symbols for circuits, logic gates, machines, mechanics and optics; automatic check for overlaps and loose wires; PNG preview; .tikzdoc file for retouching with the mouse). Use it whenever a figure, diagram, schematic, circuit, setup, free-body diagram, flowchart or plot has to be made, improved, fixed or converted for LaTeX, even if TikZ is not mentioned, and also to turn circuitikz into plain TikZ or to open a figure in TikZ Editor.
---

# Figures with TikZ Editor

TikZ written blind almost always fails in the same ways: overlapping texts, wires that do not reach, hand-drawn symbols that
do not look like the real thing. This skill avoids that with a program that **cleans** the code, **checks** it, **compiles**
it and leaves an image for you to look at before delivering.

The program is `scripts/tikzfig.js`, in this skill's folder. It needs Node 18 or later. For the image it uses the LaTeX on the
computer (`pdflatex` and `pdftoppm`); without LaTeX, everything else still works. It does not use the network. If
`node --version` fails or you cannot run commands, follow "Without the program".

```bash
node "<skill folder>/scripts/tikzfig.js" symbols diode        # searches symbols (no words: all of them)
node "<skill folder>/scripts/tikzfig.js" build figure.tikz    # creates figure_fig.tikz, .tex, .tikzdoc, .pdf and .png
```

## How to work

1. **Plan on a grid.** Before writing, decide what the figure must say and where each piece goes, in multiples of 0.5 cm.
   Symbol pins fall on multiples of 0.25, so wires come out straight by themselves.
2. **Look up the symbols** with `symbols`. It gives the id, the size and the position of each pin. Ids are Spanish words, but
   the search works in English. Do not draw a symbol by hand if it exists.
3. **Write** `figure.tikz` with what the engine supports (below and in `reference.md`).
4. **Run `build`** and act on the report:
   - `REVIEW`: overlaps, lines over texts, short wires and loose pins. Fix them unless they are intended (a free input, for
     example). Text sizes are approximate.
   - `UNCONVERTED`: that command is kept and compiled, but cannot be edited in the app. Rewrite it if there is a simple way.
   - `APPROXIMATED`: the app draws something similar, not identical. Make sure the meaning does not change.
5. **Look at the PNG.** This step improves the result the most: the report does not judge the composition, the pgfplots axes or
   whether the figure is understandable. If something looks wrong, fix `figure.tikz` and repeat.
6. **Deliver** the contents of `_fig.tikz` (ready to paste; its first lines say which packages it needs) and mention that the
   `.tikzdoc` opens in TikZ Editor for retouching with the mouse. Mention anything left unconverted.

If a figure already exists (TikZ or circuitikz), run it straight through `build`: the report says what is wrong and the output
is already converted.

## Symbols

`\pic[options] (Name) at (x,y) {id};` There is nothing to define: `build` adds the definition. Pins are coordinates named
`(Name-pin)`.

```latex
\begin{tikzpicture}[thick]
  \pic (R) at (1,2) {resistencia} node[above] at (1,2.25) {$R$};
  \pic[rotate=-90] (C) at (3,1) {condensador} node[right] at (3.5,1) {$C$};
  \pic[rotate=-90] (V) at (0,1) {fuente_tension} node[left] at (-0.5,1) {$V$};
  \draw (R-b) -| (C-a);
  \draw (C-b) |- (V-b);
\end{tikzpicture}
```

- Two-terminal parts are 2 cm long: `a` at (-1,0) and `b` at (1,0). Place their center 1 cm away from each end.
- With `rotate=-90`, `a` is at the top and `b` at the bottom; with `rotate=90`, the other way round. The + of
  `fuente_tension`, `bateria` and `pila` is at `a`.
- The label goes as a `node` right after the symbol, on the edge of its box (center ± half its size), so it stays with it.
- Flip with `xscale=-1`; resize with `scale`. Mark the crossings that do connect with `\fill (x,y) circle (1.5pt);`.

## Without the program

In a chat with no terminal, or without Node, the work is the same but you do the checking:

1. Look up the symbols in `symbols.md`: it has the id, the pins and the definition of all 90.
2. Copy the definition of every symbol you use, **as is**, into the `tikzpicture` options. LaTeX does not know it otherwise.
3. Go over the coordinates: every wire ends at a pin, no text falls on a stroke or on another text, and labels stay outside the
   symbol's box. If LaTeX is available, compile and look at the image.
4. Deliver the code with its packages in a comment (`% \usepackage{tikz}`) and say that you could **not** check it, if that is the
   case. Do not make up the report or the `.tikzdoc`: the user gets it in TikZ Editor with **Import…**.

```latex
% \usepackage{tikz}
\begin{tikzpicture}[thick,
  resistencia/.pic={...copied from symbols.md...}]
  \pic (R) at (1,0) {resistencia} node[above] at (1,0.25) {$R$};
\end{tikzpicture}
```

## Making a good figure

- **One idea per figure.** Remove whatever does not help to understand it.
- **6 to 12 cm wide.** To shrink it use `--scale`, which leaves the fonts alone; `scale` or `\resizebox` make them unreadable.
- **Align.** Shared rows and columns, equal gaps, wires only horizontal and vertical (`-|`, `|-`).
- **Labels off the strokes**, always on the same side and with some room. Quantities in `$...$`, units in `\mathrm`.
- **Few colors, with a meaning:** two or three hues (`blue!80!black`, `red!80!black`) and light fills (`blue!10`). It must also
  be readable in black and white.
- **Line-width hierarchy:** the main thing `thick` or `very thick`, dimensions and helpers `thin` or `dashed`.
- **Named styles** (`box/.style={draw, thick, fill=blue!10}`) instead of repeated options.
- **Correct physics:** forces from the point where they act, normals perpendicular, lengths in proportion. The program does not
  check this.
- **Plots with pgfplots,** not `plot`: axes with name and unit, enough `samples`, and a legend that does not cover the data.

## More detail

- `reference.md`: which commands the engine supports, which it does not and what to use instead. Read it if something comes out
  `UNCONVERTED` or if you are going to use relative nodes, loops, circuitikz, pgfplots or 3D.
- `symbols.md`: the 90 symbols with their definitions. Only needed without the program; it is long, search it.
- `ejemplos/` (examples): `amplificador` (amplifier), `semisumador` (half adder), `plano` (forces) and `grafico` (plot). Start
  from the closest one.
