# TikZ Editor

**Español** · [English](README.en.md)

Figuras para LaTeX sin escribir TikZ a mano. Hay dos formas de usarlo, y se combinan:

- **[La aplicación](#la-aplicación):** un programa de Windows para dibujar como en PowerPoint y obtener código TikZ corto y
  legible. Funciona sin conexión, en español y en inglés.
- **[La skill para IA](#la-skill-para-ia):** enseña a Claude, ChatGPT, Gemini y Antigravity a hacer figuras con el mismo motor
  de la aplicación. Lo que hace la IA se abre después en el programa para retocarlo con el ratón.

![Ventana de TikZ Editor](docs/app-es.png)

## Descargas

| Archivo | Para qué |
|---|---|
| [TikZ-Editor-1.0.0.exe](https://github.com/malvarezdam/Tikz-Editor/releases/latest/download/TikZ-Editor-1.0.0.exe) | La aplicación para Windows |
| [tikz-editor-skill-es.zip](https://github.com/malvarezdam/Tikz-Editor/releases/latest/download/tikz-editor-skill-es.zip) | La skill para Claude, ChatGPT, Codex, Antigravity y Gemini CLI |
| [tikz-editor-gemini-es.zip](https://github.com/malvarezdam/Tikz-Editor/releases/latest/download/tikz-editor-gemini-es.zip) | La skill para la app de Gemini (gemini.google.com) |
| [tikz-editor-chat-es.md](https://github.com/malvarezdam/Tikz-Editor/releases/latest/download/tikz-editor-chat-es.md) | Todo en un archivo, para chats que no admiten skills |

Las versiones en inglés de la skill están en la [página de versiones](https://github.com/malvarezdam/Tikz-Editor/releases).

## La skill para IA

Las IA suelen fallar en lo mismo cuando escriben TikZ: textos encimados, cables que no llegan y símbolos que no se parecen a
lo que son. La skill `tikz-editor` les da:

- los **90 símbolos** de la biblioteca, con la posición exacta de cada terminal;
- un programa que **limpia** el código, **avisa** de solapes y cables sueltos, y lo **compila** para que la IA vea la imagen y
  la corrija antes de entregarla;
- un archivo **`.tikzdoc`** que se abre en la aplicación;
- pautas de composición, qué órdenes de TikZ usar y ejemplos resueltos.

Estas figuras son los ejemplos que trae:

| | |
|---|---|
| ![Amplificador con transistor](docs/ej-amplificador.png) | ![Fuerzas en un plano inclinado](docs/ej-plano.png) |
| ![Semisumador](docs/ej-semisumador.png) | ![Oscilación amortiguada](docs/ej-grafico.png) |

### Instalarla

**En los programas de escritorio y de terminal** basta con descomprimir `tikz-editor-skill-es.zip` en la carpeta de skills:

| IA | Carpeta para todos tus proyectos | Carpeta de un solo proyecto |
|---|---|---|
| Claude Code | `~/.claude/skills/` | `.claude/skills/` |
| ChatGPT (escritorio) y Codex | `~/.agents/skills/` | `.agents/skills/` |
| Antigravity | `~/.gemini/config/skills/` | `.agents/skills/` |
| Gemini CLI | `~/.gemini/skills/` | `.gemini/skills/` |

`~` es tu carpeta de usuario. En Windows, con el archivo en Descargas, abre PowerShell y ejecuta la línea de tu IA:

```powershell
# Claude Code
Expand-Archive "$HOME\Downloads\tikz-editor-skill-es.zip" "$HOME\.claude\skills" -Force
# ChatGPT (escritorio) y Codex
Expand-Archive "$HOME\Downloads\tikz-editor-skill-es.zip" "$HOME\.agents\skills" -Force
# Antigravity
Expand-Archive "$HOME\Downloads\tikz-editor-skill-es.zip" "$HOME\.gemini\config\skills" -Force
# Gemini CLI
Expand-Archive "$HOME\Downloads\tikz-editor-skill-es.zip" "$HOME\.gemini\skills" -Force
```

Tiene que quedar `…/skills/tikz-editor/SKILL.md`. Abre después una conversación nueva. Instala un solo idioma: los dos usan el
mismo nombre.

**En las páginas web** se sube el archivo sin descomprimir:

- **Claude** (claude.ai): activa la ejecución de código en *Settings → Capabilities*. Luego, en *Customize → Skills*, pulsa
  **+ → Create skill → Upload a skill** y elige `tikz-editor-skill-es.zip`. Si tu menú muestra *Plugins* en vez de
  *Customize*, es **Add → Upload plugin**.
- **ChatGPT** (chatgpt.com): *Plugins → Skills → Add → Upload from your computer*, con `tikz-editor-skill-es.zip`. OpenAI lo
  ofrece en los planes Business, Enterprise, Healthcare y Edu. Con otro plan, usa el archivo único de abajo.
- **Gemini** (gemini.google.com): *Customize → Skills → Create → Upload*, con **`tikz-editor-gemini-es.zip`**. El otro `.zip`
  no sirve aquí, porque Gemini pide `SKILL.md` en la raíz.
- **Cualquier otro chat:** adjunta `tikz-editor-chat-es.md` a la conversación, o añádelo a los archivos de un proyecto, y pide
  la figura.

Estos menús cambian a menudo. Las guías oficiales son las de
[Claude](https://support.claude.com/en/articles/12512180-use-skills-in-claude),
[ChatGPT](https://help.openai.com/en/articles/20001066-skills-in-chatgpt),
[Codex](https://developers.openai.com/codex/skills),
[Gemini](https://support.google.com/gemini/answer/17094296),
[Gemini CLI](https://geminicli.com/docs/cli/using-agent-skills/) y
[Antigravity](https://antigravity.google/docs/skills).

### Qué necesita

- **[Node.js](https://nodejs.org) 18 o posterior,** para limpiar, comprobar y crear el `.tikzdoc`.
- **LaTeX** (MiKTeX o TeX Live), para que la IA vea la imagen. Sin LaTeX, el resto funciona.
- **Nada más,** si la IA no puede ejecutar programas: usa las definiciones que lleva la skill y revisa las coordenadas ella
  misma. Entonces la figura llega sin comprobar; pégala en la aplicación con **Importar…** para verla.

### Usarla

Pide la figura con normalidad; la IA debería elegir la skill sola:

> Hazme el esquema de un filtro RC paso bajo con la entrada a la izquierda, para un informe en LaTeX.

> Dibuja el diagrama de fuerzas de un bloque sobre un plano inclinado de 30° con rozamiento.

> Este circuito de circuitikz tiene las etiquetas encimadas. Arréglalo y pásalo a TikZ normal.

Si no la usa, nómbrala: `/tikz-editor` en Claude Code, `$tikz-editor` en Codex, `@` en ChatGPT, `/` en Gemini, o «usa la skill
tikz-editor» en cualquiera. Codex suele necesitarlo, porque ya no lee la descripción de las skills al empezar.

La IA deja junto a tu archivo `figura_fig.tikz` (para pegar en tu documento), `.tex`, `.pdf`, `.png` y `.tikzdoc` (para abrir
en la aplicación).

### Usar el programa sin IA

Dentro de la carpeta de la skill:

```
node scripts/tikzfig.js symbols diodo          # busca símbolos y sus terminales
node scripts/tikzfig.js build figura.tikz      # limpia, comprueba y compila
node scripts/tikzfig.js                        # todas las opciones
```

## La aplicación

### Instalar

Descarga y ejecuta [TikZ-Editor-1.0.0.exe](https://github.com/malvarezdam/Tikz-Editor/releases/latest/download/TikZ-Editor-1.0.0.exe), y elige la carpeta. No hace falta ser administrador. El
instalador no está firmado, así que Windows puede avisar: «Más información» → «Ejecutar de todas formas». Los dibujos
(`.tikzdoc`) se abren con doble clic.

El idioma es el de Windows la primera vez; se cambia en **Ver → Idioma / Language** sin perder el dibujo abierto.

### La ventana

- **Izquierda:** herramientas (figuras, texto y unión, gráficos) y el botón **Símbolos** (`S`), que abre la galería.
- **Centro:** el dibujo y, debajo, su código TikZ al momento. El título «Código TikZ» pliega esa parte.
- **Derecha:** pestaña **Propiedades** (medidas, texto, colores, orden) y pestaña **Capas** (ocultar, bloquear, reordenar).
- **Arriba:** nuevo, abrir, guardar, deshacer, ver todo, exportar, preferencias y ayuda. `F1` muestra todos los atajos.

### Qué se puede dibujar

| | |
|---|---|
| Figuras | rectángulos, elipses, líneas, curvas, arcos, puntos y cuadrículas |
| Texto | normal o con fórmulas entre `$...$`, dentro o fuera de las figuras |
| Uniones | conectores que siguen a las figuras cuando se mueven |
| Gráficos | funciones, ejes con datos o barras, polares y superficies 3D (pgfplots) |
| Imágenes | archivos o pegadas con `Ctrl+V` |
| Símbolos | 90: circuitos, puertas lógicas, máquinas, mecánica y óptica |

#### Símbolos

![Los 90 símbolos de la biblioteca](docs/simbolos.png)

1. Pulsa `S` y busca por nombre («diodo», «NAND», «motor») o por categoría.
2. Haz clic en el símbolo y después en el lienzo, o arrástralo. Con `Mayús` pones varios seguidos.
3. Gira con `Ctrl+R`. En Propiedades se refleja, se le pone etiqueta y se elige su lado.
4. Para los cables usa el conector (`A`) y arrastra de un terminal a otro (los círculos azules).

En el código, cada símbolo es un `\pic` de TikZ: se define una vez y cada uso ocupa una línea. No necesita circuitikz.

### Llevarlo a LaTeX

- **Copiar** pone el código en el portapapeles; `Ctrl+E` guarda un `.tex` completo que ya compila.
- Las primeras líneas del código dicen qué paquetes necesita el documento (`tikz`, `pgfplots`, `graphicx`).
- También exporta PNG y SVG desde el menú Archivo.
- **Preferencias** (`Ctrl+,`): decimales, escala del código, rejilla y si se escriben las líneas de comentario.

### Importar TikZ

`Importar…` convierte código TikZ en figuras editables. Lo que no reconoce se conserva tal cual como un bloque de código,
no se pierde. Todavía no convierte parábolas, intersecciones ni puntas dobles como `|<->|`.

También lee **circuitikz**: `to[R=$R_1$, i=$i$, v=$v$]`, fuentes, diodos, transistores, puertas lógicas, amplificadores,
tierras… pasan a símbolos, y los cables entre patas, a conectores. El resultado ya no necesita circuitikz, salvo que quede
algún componente sin convertir. Los símbolos son los de esta aplicación: algunos dibujos cambian un poco.

## Para desarrollar

```
npm install      # una vez
npm run dev      # abrir en desarrollo
npm test         # tests
npm run dist     # crear el instalador en dist/
npm run skill    # crear los paquetes de la skill en dist/
```

| Carpeta | Contenido |
|---|---|
| `src/main`, `src/preload` | la parte de Electron: ventana, menús y archivos |
| `src/renderer/src` | la interfaz, el importador y el exportador |
| `src/skill` | el programa de la skill (`tikzfig`) y su repaso de figuras |
| `skill` | las instrucciones de la skill en los dos idiomas, los ejemplos y el montaje de los paquetes |

Para añadir un símbolo basta una entrada en `src/renderer/src/symbols/library.ts`: sirve para la galería, el lienzo, el
código, la importación y la skill.

Los textos se escriben en español con `tr('…')` y su versión inglesa va en `src/shared/en.ts`; un test avisa si falta alguna.

## Licencia

[MIT](LICENSE): puedes usarlo, modificarlo y compartirlo si conservas el aviso de autoría.
