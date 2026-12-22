# What the engine supports

Nothing else is lost: it stays as a code block, is compiled all the same and is listed under `UNCONVERTED`.

## Supported

| Topic | Commands |
|---|---|
| Paths | `--`, `-\|`, `\|-`, `rectangle`, `circle`, `ellipse`, `arc`, `grid`, `.. controls ..`, `cycle`, `to[bend left]`, `to[out=,in=]` |
| Coordinates | Cartesian, polar `(30:2)`, relative `+` and `++`, `($(a)!0.5!(b)$)`, `(a.north)`, `(a \|- b)`, `\coordinate` |
| Nodes | `draw`, `fill`, `circle`, `rounded corners`, `minimum width/height/size`, `inner sep`, `text width`, `align`, `right=of a`, `label=` |
| Styles | named, `\tikzset`, colors like `blue!20`, `\definecolor`, line widths, dashes, `opacity`, tips `stealth`, `latex`, `->` |
| Repetition | `\foreach` (also with `\x/\y` and `...`), `\def` and `\newcommand` without arguments, `\pgfmathsetmacro` |
| Transforms | `shift`, `rotate`, `scale`, `xscale`, `yscale`, `scope` |
| Functions | `plot (\x,{...})` with `domain` and `samples` |
| pgfplots | `axis`, logarithmic and polar axes, `\addplot` with a formula, `coordinates` or inline `table`, bars, `fill between`, legend |
| pgfplots 3D | `\addplot3` with `surf`, `mesh`, curves and points; the color maps built into pgfplots |
| circuitikz | `to[R=$R$, v=$v$, i=$i$, *-o]`, transistors, op amps, gates, flip-flops, grounds; American and European styles |

## Not supported, and what to use

| Avoid | Instead |
|---|---|
| `intersections` | compute the point, or `(a \|- b)` for a right-angle crossing |
| `\|<->\|` tips | `<->` and two short ticks, or the `{Bar}` tip |
| `decorate` (springs, braces) | the `muelle` (spring) symbol; for a brace, a dimension with `<->` |
| `pattern`, `shade`, gradients | a light fill (`gray!20`); for the ground, the `suelo` symbol |
| `parabola` | `plot (\x,{\x^2})` |
| `loop above` | `\draw[->] (a) .. controls (-0.5,1.5) and (0.5,1.5) .. (a);` |
| `child` (trees) | nodes with `below left=of` and arrows |
| macros with arguments | a named style or `\foreach` |
| error bars, tables from a file | write the data in `coordinates`; error bars stay as a block |
| drawing inside `axis` | `\addplot`, or figures outside the `axis` |

## Recipes

**Flowchart**

```latex
\begin{tikzpicture}[node distance=1cm, box/.style={draw, thick, rounded corners, fill=blue!10, minimum width=2.6cm, minimum height=0.9cm}]
  \node[box] (a) {Measure};
  \node[box, right=of a] (b) {Fit};
  \node[box, right=of b] (c) {Compare};
  \draw[->, thick] (a) -- (b);
  \draw[->, thick] (b) -- (c);
  \draw[->, thick] (c) -- ++(0,-1.2) -| (a);
\end{tikzpicture}
```

**Dimension**: `\draw[<->] (0,-0.5) -- node[below] {$L$} (4,-0.5);`

**Angle**: `\draw (1,0) arc[start angle=0, end angle=30, radius=1]; \node at (15:1.3) {$\theta$};`

**Surface**

```latex
\begin{tikzpicture}
  \begin{axis}[width=9cm, height=7cm, view={35}{30}, xlabel={$x$}, ylabel={$y$}, zlabel={$z$}, colormap/viridis]
    \addplot3[surf, domain=-2:2, y domain=-2:2, samples=25] {x*exp(-x^2-y^2)};
  \end{axis}
\end{tikzpicture}
```
