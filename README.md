# TikZ Editor

**Español** · [English](README.en.md)

Programa de Windows para dibujar figuras como en PowerPoint y llevárselas a LaTeX en código TikZ corto y legible.
Funciona sin conexión, en español y en inglés.

![Ventana de TikZ Editor](docs/app-es.png)

## Instalar

Descarga `TikZ-Editor-1.0.0.exe` de la [página de versiones](https://github.com/malvarezdam/Tikz-Editor/releases), ejecútalo
y elige la carpeta. No hace falta ser administrador. El instalador no está firmado, así que Windows puede avisar: «Más
información» → «Ejecutar de todas formas». Los dibujos (`.tikzdoc`) se abren con doble clic.

El idioma es el de Windows la primera vez; se cambia en **Ver → Idioma / Language** sin perder el dibujo abierto.

## La ventana

- **Izquierda:** herramientas (figuras, texto y unión, gráficos) y el botón **Símbolos** (`S`), que abre la galería.
- **Centro:** el dibujo y, debajo, su código TikZ al momento. El título «Código TikZ» pliega esa parte.
- **Derecha:** pestaña **Propiedades** (medidas, texto, colores, orden) y pestaña **Capas** (ocultar, bloquear, reordenar).
- **Arriba:** nuevo, abrir, guardar, deshacer, ver todo, exportar, preferencias y ayuda. `F1` muestra todos los atajos.

## Qué se puede dibujar

| | |
|---|---|
| Figuras | rectángulos, elipses, líneas, curvas, arcos, puntos y cuadrículas |
| Texto | normal o con fórmulas entre `$...$`, dentro o fuera de las figuras |
| Uniones | conectores que siguen a las figuras cuando se mueven |
| Gráficos | funciones, ejes con datos o barras, polares y superficies 3D (pgfplots) |
| Imágenes | archivos o pegadas con `Ctrl+V` |
| Símbolos | circuitos, puertas lógicas, máquinas, mecánica y óptica |

### Símbolos

1. Pulsa `S` y busca por nombre («diodo», «NAND», «motor») o por categoría.
2. Haz clic en el símbolo y después en el lienzo, o arrástralo. Con `Mayús` pones varios seguidos.
3. Gira con `Ctrl+R`. En Propiedades se refleja, se le pone etiqueta y se elige su lado.
4. Para los cables usa el conector (`A`) y arrastra de un terminal a otro (los círculos azules).

En el código, cada símbolo es un `\pic` de TikZ: se define una vez y cada uso ocupa una línea. No necesita circuitikz.

## Llevarlo a LaTeX

- **Copiar** pone el código en el portapapeles; `Ctrl+E` guarda un `.tex` completo que ya compila.
- La primera línea del código dice qué paquetes necesita el documento (`tikz`, `pgfplots`, `graphicx`).
- También exporta PNG y SVG desde el menú Archivo.
- **Preferencias** (`Ctrl+,`): decimales, escala del código, rejilla y si se escriben las líneas de comentario.

## Importar TikZ

`Importar…` convierte código TikZ en figuras editables. Lo que no reconoce se conserva tal cual como un bloque de código,
no se pierde. Todavía no convierte parábolas, intersecciones ni puntas dobles como `|<->|`.

También lee **circuitikz**: `to[R=$R_1$, i=$i$, v=$v$]`, fuentes, diodos, transistores, puertas lógicas, amplificadores,
tierras… pasan a símbolos, y los cables entre patas, a conectores. El resultado ya no necesita circuitikz, salvo que quede
algún componente sin convertir. Los símbolos son los de esta aplicación: algunos dibujos cambian un poco.

## Skill para la IA

La skill `tikz-editor` enseña a Claude a hacer figuras con este mismo motor: busca los símbolos de la biblioteca, limpia el
código, avisa de textos encimados y cables sueltos, lo compila para ver la imagen y deja un `.tikzdoc` que se abre en la app.

- **Claude Code:** descarga `tikz-editor-skill-es.zip` de la página de versiones y descomprímelo en `~/.claude/skills/`.
- Necesita Node 18 o posterior; para la vista previa, también LaTeX.

El programa que usa también sirve solo: `node tikzfig.mjs build figura.tikz`. Las instrucciones están en [skill/es](skill/es/SKILL.md).

## Para desarrollar

```
npm install      # una vez
npm run dev      # abrir en desarrollo
npm test         # tests
npm run dist     # crear el instalador en dist/
npm run skill    # montar la skill en dist/skill/
```

El código está en `src/`: `main` y `preload` (Electron) y `renderer/src` (la interfaz). Para añadir un símbolo basta una
entrada en `src/renderer/src/symbols/library.ts`: sirve para la galería, el lienzo, el código y la importación.

Los textos se escriben en español con `tr('…')` y su versión inglesa va en `src/shared/en.ts`; un test avisa si falta alguna.

## Licencia

[MIT](LICENSE): puedes usarlo, modificarlo y compartirlo si conservas el aviso de autoría.
