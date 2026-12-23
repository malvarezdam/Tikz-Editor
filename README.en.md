# TikZ Editor

[Español](README.md) · **English**

Figures for LaTeX without writing TikZ by hand. There are two ways to use it, and they work together:

- **[The application](#the-application):** a Windows program to draw as you would in PowerPoint and get short, readable TikZ
  code. It works offline, in English and Spanish.
- **[The AI skill](#the-ai-skill):** teaches Claude, ChatGPT, Gemini and Antigravity to make figures with the application's own
  engine. What the AI makes can then be opened in the program and retouched with the mouse.

![TikZ Editor window](docs/app-en.png)

## Downloads

| File | What for |
|---|---|
| [TikZ-Editor-1.0.0.exe](https://github.com/malvarezdam/Tikz-Editor/releases/latest/download/TikZ-Editor-1.0.0.exe) | The Windows application |
| [tikz-editor-skill-en.zip](https://github.com/malvarezdam/Tikz-Editor/releases/latest/download/tikz-editor-skill-en.zip) | The skill for Claude, ChatGPT, Codex, Antigravity and Gemini CLI |
| [tikz-editor-gemini-en.zip](https://github.com/malvarezdam/Tikz-Editor/releases/latest/download/tikz-editor-gemini-en.zip) | The skill for the Gemini app (gemini.google.com) |
| [tikz-editor-chat-en.md](https://github.com/malvarezdam/Tikz-Editor/releases/latest/download/tikz-editor-chat-en.md) | Everything in one file, for chats without skills |

The Spanish versions of the skill are on the [releases page](https://github.com/malvarezdam/Tikz-Editor/releases).

## The AI skill

AIs tend to fail in the same ways when they write TikZ: overlapping texts, wires that do not reach and symbols that do not look
like the real thing. The `tikz-editor` skill gives them:

- the library's **90 symbols**, with the exact position of every pin;
- a program that **cleans** the code, **warns** about overlaps and loose wires, and **compiles** it so the AI can see the image
  and fix it before delivering;
- a **`.tikzdoc`** file that opens in the application;
- composition guidelines, which TikZ commands to use, and worked examples.

These figures are the examples it includes:

| | |
|---|---|
| ![Transistor amplifier](docs/ej-amplificador.png) | ![Forces on an inclined plane](docs/ej-plano.png) |
| ![Half adder](docs/ej-semisumador.png) | ![Damped oscillation](docs/ej-grafico.png) |

### Installing it

**In desktop and terminal programs,** just unzip `tikz-editor-skill-en.zip` into the skills folder:

| AI | Folder for all your projects | Folder for a single project |
|---|---|---|
| Claude Code | `~/.claude/skills/` | `.claude/skills/` |
| ChatGPT (desktop) and Codex | `~/.agents/skills/` | `.agents/skills/` |
| Antigravity | `~/.gemini/config/skills/` | `.agents/skills/` |
| Gemini CLI | `~/.gemini/skills/` | `.gemini/skills/` |

`~` is your user folder. On Windows, with the file in Downloads, open PowerShell and run the line for your AI:

```powershell
# Claude Code
Expand-Archive "$HOME\Downloads\tikz-editor-skill-en.zip" "$HOME\.claude\skills" -Force
# ChatGPT (desktop) and Codex
Expand-Archive "$HOME\Downloads\tikz-editor-skill-en.zip" "$HOME\.agents\skills" -Force
# Antigravity
Expand-Archive "$HOME\Downloads\tikz-editor-skill-en.zip" "$HOME\.gemini\config\skills" -Force
# Gemini CLI
Expand-Archive "$HOME\Downloads\tikz-editor-skill-en.zip" "$HOME\.gemini\skills" -Force
```

The result must be `…/skills/tikz-editor/SKILL.md`. Then start a new conversation. Install only one language: both use the same
name.

**On the websites** you upload the file without unzipping it:

- **Claude** (claude.ai): turn on code execution in *Settings → Capabilities*. Then, in *Customize → Skills*, click
  **+ → Create skill → Upload a skill** and choose `tikz-editor-skill-en.zip`. If your menu shows *Plugins* instead of
  *Customize*, it is **Add → Upload plugin**.
- **ChatGPT** (chatgpt.com): *Plugins → Skills → Add → Upload from your computer*, with `tikz-editor-skill-en.zip`. OpenAI offers
  this on the Business, Enterprise, Healthcare and Edu plans. On other plans, use the single file below.
- **Gemini** (gemini.google.com): *Customize → Skills → Create → Upload*, with **`tikz-editor-gemini-en.zip`**. The other `.zip`
  does not work here, because Gemini wants `SKILL.md` at the root.
- **Any other chat:** attach `tikz-editor-chat-en.md` to the conversation, or add it to a project's files, and ask for the
  figure.

These menus change often. The official guides are those of
[Claude](https://support.claude.com/en/articles/12512180-use-skills-in-claude),
[ChatGPT](https://help.openai.com/en/articles/20001066-skills-in-chatgpt),
[Codex](https://developers.openai.com/codex/skills),
[Gemini](https://support.google.com/gemini/answer/17094296),
[Gemini CLI](https://geminicli.com/docs/cli/using-agent-skills/) and
[Antigravity](https://antigravity.google/docs/skills).

### What it needs

- **[Node.js](https://nodejs.org) 18 or later,** to clean, check and create the `.tikzdoc`.
- **LaTeX** (MiKTeX or TeX Live), so the AI can see the image. Without LaTeX, the rest works.
- **Nothing else,** if the AI cannot run programs: it uses the definitions included in the skill and goes over the coordinates
  itself. The figure then arrives unchecked; paste it into the application with **Import…** to see it.

### Using it

Ask for the figure as usual; the AI should pick the skill by itself:

> Make me the schematic of an RC low-pass filter with the input on the left, for a LaTeX report.

> Draw the free-body diagram of a block on a 30° inclined plane with friction.

> The labels overlap in this circuitikz circuit. Fix it and turn it into plain TikZ.

If it does not, name it: `/tikz-editor` in Claude Code, `$tikz-editor` in Codex, `@` in ChatGPT, `/` in Gemini, or "use the
tikz-editor skill" in any of them. Codex often needs it, because it no longer reads skill descriptions at the start.

Next to your file, the AI leaves `figure_fig.tikz` (to paste into your document), `.tex`, `.pdf`, `.png` and `.tikzdoc` (to open
in the application).

### Using the program without AI

Inside the skill's folder:

```
node scripts/tikzfig.js symbols diode          # searches symbols and their pins
node scripts/tikzfig.js build figure.tikz      # cleans, checks and compiles
node scripts/tikzfig.js                        # all the options
```

## The application

### Install

Download and run [TikZ-Editor-1.0.0.exe](https://github.com/malvarezdam/Tikz-Editor/releases/latest/download/TikZ-Editor-1.0.0.exe), and choose the folder. You do not need to be an
administrator. The installer is not signed, so Windows may warn you: "More info" → "Run anyway". Drawings (`.tikzdoc`) open with
a double click.

The first time, the language is Spanish if Windows is in Spanish and English otherwise; change it in **View → Idioma /
Language** without losing the open drawing.

### The window

- **Left:** tools (figures, text and connection, plots) and the **Symbols** button (`S`), which opens the gallery.
- **Center:** the drawing and, below it, its TikZ code, always up to date. The "TikZ code" title folds that part.
- **Right:** the **Properties** tab (sizes, text, colors, order) and the **Layers** tab (hide, lock, reorder).
- **Top:** new, open, save, undo, fit, export, preferences and help. `F1` shows every shortcut.

### What you can draw

| | |
|---|---|
| Figures | rectangles, ellipses, lines, curves, arcs, dots and grids |
| Text | plain or with formulas between `$...$`, inside or outside the figures |
| Connections | connectors that follow the figures when they move |
| Plots | functions, axes with data or bars, polar axes and 3D surfaces (pgfplots) |
| Images | files, or pasted with `Ctrl+V` |
| Symbols | 90: circuits, logic gates, machines, mechanics and optics |

#### Symbols

![The 90 symbols in the library](docs/simbolos.png)

1. Press `S` and search by name ("diode", "NAND", "motor") or by category.
2. Click the symbol and then the canvas, or drag it. Hold `Shift` to place several in a row.
3. Rotate with `Ctrl+R`. In Properties you can flip it, give it a label and choose the label's side.
4. For wires, use the connector (`A`) and drag from one pin to another (the blue circles).

In the code, each symbol is a TikZ `\pic`: it is defined once and each use takes one line. It does not need circuitikz.

### Taking it to LaTeX

- **Copy** puts the code on the clipboard; `Ctrl+E` saves a complete `.tex` that already compiles.
- The first lines of the code say which packages the document needs (`tikz`, `pgfplots`, `graphicx`).
- It also exports PNG and SVG from the File menu.
- **Preferences** (`Ctrl+,`): decimals, code scale, grid and whether the comment lines are written.

### Importing TikZ

`Import…` turns TikZ code into editable figures. Whatever it does not recognize is kept as it is in a code block, not lost. It
does not convert parabolas, intersections or double tips such as `|<->|` yet.

It also reads **circuitikz**: `to[R=$R_1$, i=$i$, v=$v$]`, sources, diodes, transistors, logic gates, amplifiers, grounds…
become symbols, and the wires between pins become connectors. The result no longer needs circuitikz, unless some component is
left unconverted. The symbols are this application's own, so some drawings change slightly.

## Development

```
npm install      # once
npm run dev      # open in development
npm test         # tests
npm run dist     # build the installer in dist/
npm run skill    # build the skill packages in dist/
```

| Folder | Contents |
|---|---|
| `src/main`, `src/preload` | the Electron side: window, menus and files |
| `src/renderer/src` | the interface, the importer and the exporter |
| `src/skill` | the skill's program (`tikzfig`) and its figure check |
| `skill` | the skill's instructions in both languages, the examples and the package build |

To add a symbol, one entry in `src/renderer/src/symbols/library.ts` is enough for the gallery, the canvas, the code, the
importer and the skill.

Texts are written in Spanish with `tr('…')` and their English version goes in `src/shared/en.ts`; a test warns if one is missing.

## License

[MIT](LICENSE): you may use, modify and share it as long as you keep the copyright notice.
