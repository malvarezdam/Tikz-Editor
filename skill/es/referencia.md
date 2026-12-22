# Qué admite el motor

Lo demás no se pierde: queda como bloque de código, se compila igual y sale en `SIN CONVERTIR`.

## Admitido

| Tema | Órdenes |
|---|---|
| Caminos | `--`, `-\|`, `\|-`, `rectangle`, `circle`, `ellipse`, `arc`, `grid`, `.. controls ..`, `cycle`, `to[bend left]`, `to[out=,in=]` |
| Coordenadas | cartesianas, polares `(30:2)`, relativas `+` y `++`, `($(a)!0.5!(b)$)`, `(a.north)`, `(a \|- b)`, `\coordinate` |
| Nodos | `draw`, `fill`, `circle`, `rounded corners`, `minimum width/height/size`, `inner sep`, `text width`, `align`, `right=of a`, `label=` |
| Estilos | con nombre, `\tikzset`, colores `blue!20`, `\definecolor`, grosores, trazos, `opacity`, puntas `stealth`, `latex`, `->` |
| Repetición | `\foreach` (también con `\x/\y` y `...`), `\def` y `\newcommand` sin argumentos, `\pgfmathsetmacro` |
| Transformar | `shift`, `rotate`, `scale`, `xscale`, `yscale`, `scope` |
| Funciones | `plot (\x,{...})` con `domain` y `samples` |
| pgfplots | `axis`, ejes logarítmicos y polares, `\addplot` con fórmula, `coordinates` o `table` en línea, barras, `fill between`, leyenda |
| pgfplots 3D | `\addplot3` con `surf`, `mesh`, curvas y puntos; mapas de color propios de pgfplots |
| circuitikz | `to[R=$R$, v=$v$, i=$i$, *-o]`, transistores, operacional, puertas, biestables, tierras; estilos americano y europeo |

## No admitido, y qué usar

| Evita | En su lugar |
|---|---|
| `intersections` | calcula el punto, o `(a \|- b)` si es un cruce en ángulo recto |
| puntas `\|<->\|` | `<->` y dos rayitas cortas, o la punta `{Bar}` |
| `decorate` (muelles, llaves) | símbolo `muelle`; para una llave, una cota con `<->` |
| `pattern`, `shade`, degradados | relleno claro (`gray!20`); para el suelo, el símbolo `suelo` |
| `parabola` | `plot (\x,{\x^2})` |
| `loop above` | `\draw[->] (a) .. controls (-0.5,1.5) and (0.5,1.5) .. (a);` |
| `child` (árboles) | nodos con `below left=of` y flechas |
| macros con argumentos | un estilo con nombre o `\foreach` |
| barras de error, tablas de un archivo | escribe los datos en `coordinates`; las barras de error quedan como bloque |
| dibujar dentro de `axis` | `\addplot`, o figuras fuera del `axis` |

## Recetas

**Diagrama de flujo**

```latex
\begin{tikzpicture}[node distance=1cm, caja/.style={draw, thick, rounded corners, fill=blue!10, minimum width=2.6cm, minimum height=0.9cm}]
  \node[caja] (a) {Medir};
  \node[caja, right=of a] (b) {Ajustar};
  \node[caja, right=of b] (c) {Comparar};
  \draw[->, thick] (a) -- (b);
  \draw[->, thick] (b) -- (c);
  \draw[->, thick] (c) -- ++(0,-1.2) -| (a);
\end{tikzpicture}
```

**Cota**: `\draw[<->] (0,-0.5) -- node[below] {$L$} (4,-0.5);`

**Ángulo**: `\draw (1,0) arc[start angle=0, end angle=30, radius=1]; \node at (15:1.3) {$\theta$};`

**Superficie**

```latex
\begin{tikzpicture}
  \begin{axis}[width=9cm, height=7cm, view={35}{30}, xlabel={$x$}, ylabel={$y$}, zlabel={$z$}, colormap/viridis]
    \addplot3[surf, domain=-2:2, y domain=-2:2, samples=25] {x*exp(-x^2-y^2)};
  \end{axis}
\end{tikzpicture}
```
