# TikZ Editor

[Español](README.md) · **English**

A Windows program to draw figures as you would in PowerPoint and take them to LaTeX as short, readable TikZ code.
It works offline, in English and Spanish.

![TikZ Editor window](docs/app-en.png)

## Install

Download `TikZ-Editor-1.0.0.exe` from the [releases page](https://github.com/malvarezdam/Tikz-Editor/releases), run it and
choose the folder. You do not need to be an administrator. The installer is not signed, so Windows may warn you: "More info" →
"Run anyway". Drawings (`.tikzdoc`) open with a double click.

The first time, the language is Spanish if Windows is in Spanish and English otherwise; change it in **View → Idioma /
Language** without losing the open drawing.

## The window

- **Left:** tools (figures, text and connection, plots) and the **Symbols** button (`S`), which opens the gallery.
- **Center:** the drawing and, below it, its TikZ code, always up to date. The "TikZ code" title folds that part.
- **Right:** the **Properties** tab (sizes, text, colors, order) and the **Layers** tab (hide, lock, reorder).
- **Top:** new, open, save, undo, fit, export, preferences and help. `F1` shows every shortcut.

## What you can draw

| | |
|---|---|
| Figures | rectangles, ellipses, lines, curves, arcs, dots and grids |
| Text | plain or with formulas between `$...$`, inside or outside the figures |
| Connections | connectors that follow the figures when they move |
| Plots | functions, axes with data or bars, polar axes and 3D surfaces (pgfplots) |
| Images | files, or pasted with `Ctrl+V` |
| Symbols | 90: circuits, logic gates, machines, mechanics and optics |

### Symbols

1. Press `S` and search by name ("diode", "NAND", "motor") or by category.
2. Click the symbol and then the canvas, or drag it. Hold `Shift` to place several in a row.
3. Rotate with `Ctrl+R`. In Properties you can flip it, give it a label and choose the label's side.
4. For wires, use the connector (`A`) and drag from one pin to another (the blue circles).

In the code, each symbol is a TikZ `\pic`: it is defined once and each use takes one line. It does not need circuitikz.

## Taking it to LaTeX

- **Copy** puts the code on the clipboard; `Ctrl+E` saves a complete `.tex` that already compiles.
- The first lines of the code say which packages the document needs (`tikz`, `pgfplots`, `graphicx`).
- It also exports PNG and SVG from the File menu.
- **Preferences** (`Ctrl+,`): decimals, code scale, grid and whether the comment lines are written.

## Importing TikZ

`Import…` turns TikZ code into editable figures. Whatever it does not recognize is kept as it is in a code block, not lost. It
does not convert parabolas, intersections or double tips such as `|<->|` yet.

It also reads **circuitikz**: `to[R=$R_1$, i=$i$, v=$v$]`, sources, diodes, transistors, logic gates, amplifiers, grounds…
become symbols, and the wires between pins become connectors. The result no longer needs circuitikz, unless some component is
left unconverted. The symbols are this application's own, so some drawings change slightly.

## Skill for AI

The `tikz-editor` skill teaches Claude to make figures with this same engine: it searches the symbol library, cleans the code,
warns about overlapping texts and loose wires, compiles it to see the image and leaves a `.tikzdoc` that opens in the app.

- **Claude Code:** download `tikz-editor-skill-en.zip` from the releases page and unzip it into `~/.claude/skills/`.
- It needs Node 18 or later and, for the preview, LaTeX.

Its program also works on its own: `node tikzfig.mjs build figure.tikz`. The instructions are in [skill/en](skill/en/SKILL.md).

## Development

```
npm install      # once
npm run dev      # open in development
npm test         # tests
npm run dist     # build the installer in dist/
npm run skill    # build the skill in dist/skill/
```

The code is in `src/`: `main` and `preload` (Electron), `renderer/src` (the interface) and `skill` (the skill's program). To add
a symbol, one entry in `src/renderer/src/symbols/library.ts` is enough for the gallery, the canvas, the code and the importer.

Texts are written in Spanish with `tr('…')` and their English version goes in `src/shared/en.ts`; a test warns if one is missing.

## License

[MIT](LICENSE): you may use, modify and share it as long as you keep the copyright notice.
