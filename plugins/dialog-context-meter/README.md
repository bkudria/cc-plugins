# dialog-context-meter

Shows the context-window meter while a dialog hides the status line.

When Claude Code opens an `AskUserQuestion` dialog or a permission prompt, the dialog takes over the prompt area and the status line goes with it, so you answer without seeing how full the context window is. This mod puts the meter back:

- **Question dialogs** get a colored line above the dialog:
  ` 13% ⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣷⣀⣀⣀⣀⣀⣀⣀ · 27k/200k `
- **Permission prompts** and other tool dialogs get a plain notice line:
  `Context 42% ⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣆⣀⣀⣀ · 84k/200k`

Nothing is drawn before the session's first API response, when there is no reading yet.

## The meter

The figures come from the session itself (`$.session.usage()`), the same ones a `statusLine` command receives, so the mod works with any status line or none.

The bar is 20 braille cells. The first 20% of the window fills 15 of them, so the range where most work happens reads finely; the remaining 80% fills the last 5. The background follows how full the window is:

| Context used | Background |
| --- | --- |
| under 10% | bright green |
| 10–15% | bright yellow |
| 15–20% | yellow |
| 20% and over | bright red |

Colors are terminal palette names, so they follow your terminal theme.

## Install

    /plugin marketplace add bkudria/cc-plugins
    /plugin install dialog-context-meter@bkudria-cc-plugins

Requires a Claude Code build with plugin hooks modules (mods).

## Development

    claude plugin test plugins/dialog-context-meter
    claude plugin validate plugins/dialog-context-meter
