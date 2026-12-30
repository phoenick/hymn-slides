# Front-end description

location: /public

Shows the slides of a session (Bible passage + hymns) and keeps every open page on the same slide.
Plain HTML/CSS/JS (no build step, no framework), served by the Fastify server in the project root.

## Running

`npm start` in the project root, then open the addresses it prints. `npm test` runs the tests. On start the server checks every session file and prints any passage or hymn that is missing or empty. It refuses to start if the session it would open can't be parsed (e.g. a misspelled `ΚΑΤΗΓΟΡΙΑ`).

- `/` - slide with controls (projector laptop)
- `/?controls=0` - slide only (OBS browser source)
- `/control.html` - choose session, jump to any item or slide (OBS dock, any device)

Keys: arrows or PageUp/PageDown, `B` for blank.

`Reload` reads the text files again, so edits appear without restarting the server. It turns orange if something is wrong with them; hover to see what.

On the slide page, the arrow at the bottom right hides the controls (it turns orange when offline or when a reconnection choice is waiting), and right-click opens a menu with the session's passage and hymns. Clicking the counter (e.g. `1 / 6`) opens a menu with the slides of the current one.

## Structure

- [public/index.html](public/index.html), [public/js/main.js](public/js/main.js), [public/css/main.css](public/css/main.css) - the slide page
- [public/control.html](public/control.html), [public/js/control.js](public/js/control.js), [public/css/control.css](public/css/control.css) - the control page
- [public/js/controls.js](public/js/controls.js) - control bar, keys and lock, shared by both pages
- [public/js/menu.js](public/js/menu.js) - menus of the slide page: right-click to pick the passage or a hymn, click the counter to pick a slide
- [public/js/connection.js](public/js/connection.js) - WebSocket, local copy, working without the server
- [public/js/deckState.js](public/js/deckState.js) - navigation rules, shared with the server
- [public/sw.js](public/sw.js) - lets pages load without the server. **Add new page files to its `FILES` list**
- [public/js/fit.js](public/js/fit.js) - makes the text smaller when a slide has too much of it
- [server.js](server.js), [lib/](lib/) - server, file reading and parsing

## Data files

Text files; a blank line starts a new slide.

- `hymns/` - `<code>-<title>.txt`, with or without spaces around the dash, or just a space instead of it. The code is unique: a number, optionally with letters and a second number (`380`, `10ΥΛ`, `10ΥΛ-35`). The title is never shown on slides, only in the control bar and the lists for picking a hymn
- `passages/` - everything before the first `ΑΝΑΓΝΩΣΜΑ:` is the title slide; each `ΑΝΑΓΝΩΣΜΑ: <reference>` starts a reading, which is divided automatically into slides of 5 lines with the reference above them. Blank lines in a reading are ignored
- `sessions/` - named by date (`YYYY-MM-DD`); not kept in git:

```
ΑΝΑΓΝΩΣΜΑ: 2026-12-27-Θέμα-Ανάγνωσμα

ΚΑΤΗΓΟΡΙΑ: ΚΗΡΥΓΜΑ
10ΥΛ
380
```

`ΑΝΑΓΝΩΣΜΑ:` gives the passage file; without that label, the first line is the passage. The other lines are hymns, given by code or by file name. `ΚΑΤΗΓΟΡΙΑ:` is optional; its name is shown as a label above the hymns that follow it, wherever a hymn is picked.

## Working without the server

Pages keep the session and position in `localStorage` and carry on alone if the server is unreachable. If a page was moved meanwhile, its operator chooses "Follow the others" or "Bring the others here" on reconnection.

Refreshing a page without the server needs the service worker, which browsers allow only on `localhost` or HTTPS. On other devices, once per browser (Chrome or Edge): open `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, add `http://<server-ip>:3000`, enable, restart the browser, and open the page once while connected. Keep the server's IP address fixed.

## Principles - rules to follow

- If you notice you did something non-optimal, a mistake etc, ask the user whether to add a new rule under this Principles section, instead of just silently correcting course.
- When there are multiple ways to investigate something, try the cheapest one (least tokens/effort) first, and only escalate if it doesn't resolve the question.
- For a third-party library issue, that order is: check its official docs first, then inspect live runtime behavior (DOM, computed styles), then read its source last.
- Don't install or run browser automation tooling (Playwright, chromium-cli, etc.) to verify layout/visual changes in this project — this is a no-build-step static site, so that's heavy for the task. Ask the user to check visually, or reason from the CSS/DOM instead.

## Project-specific notes

- Text size: the ideal size is a percentage of the square, changed with `A−` / `A+`, shared by all pages and remembered by the server (`DEFAULT_SIZE` in `public/js/deckState.js` is the starting value). The square's width (`--side`) is the window's height in OBS, but the screen's height on the laptop page, so a lower window there shrinks the gaps before the text. Long lines wrap. Only slides whose text is too tall get a smaller font, just small enough to fit. Spacing inside the slide is in `em`, so that it shrinks along; `fit.js` compares the content with the height of `#slide`, so use `margin`, not `padding`, on `#slide`.

