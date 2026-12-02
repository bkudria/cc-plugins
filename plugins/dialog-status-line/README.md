# dialog-status-line

Shows your status line while a dialog hides it.

When Claude Code opens an `AskUserQuestion` dialog or a permission prompt, the dialog takes over the prompt area and the status line goes with it, so you answer without seeing what it shows — how full the context window is, which model, which branch. This mod puts it back:

- **Question dialogs** get the status line above the dialog, as it last drew: every line, with its colors and styles (24-bit, 256-color and the 16 named colors; bold, dim, italic, underline, inverse, strikethrough).
- **Permission prompts** and other tool dialogs get it as one plain notice line — a notice can't carry color, so escapes and powerline separator glyphs are dropped and lines are joined with ` · `.

It mirrors the output of whatever `statusLine` command your settings name, so it needs no configuration and follows your status line as you change it.

## Without a status line

Where there is no status line text to show — no `statusLine` command, before its first output, after a reload of the mod until the status line next draws, or on the desktop and IDE surfaces, which draw no status line — the mod shows a context meter instead:

- Question dialogs: ` 13% ⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣷⣀⣀⣀⣀⣀⣀⣀ · 27k/200k ` on a colored background.
- Permission prompts: `Context 42% ⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣆⣀⣀⣀ · 84k/200k`.

The meter reads the session's own figures (`$.session.usage()`), the ones a `statusLine` command receives. Its bar is 20 braille cells; the first 20% of the window fills 15 of them, so the range where most work happens reads finely. Its background is bright green under 10%, bright yellow from 10%, yellow from 15% and bright red from 20%. Before the session's first API response there is no reading, and the dialog is left as Claude Code draws it.

## Install

    /plugin marketplace add bkudria/cc-plugins
    /plugin install dialog-status-line@bkudria-cc-plugins

Requires a Claude Code build with plugin hooks modules (mods).

## Development

    claude plugin test plugins/dialog-status-line
    claude plugin validate plugins/dialog-status-line
