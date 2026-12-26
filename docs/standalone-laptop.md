# Standalone front end on the laptop

Status: idea, not built (written 2026-12-27).

## Problem

The projector laptop loads its page from the Node server on the main PC. If Node crashes, a page that is already open keeps working alone. If that page is **refreshed**, it may not load at all.

Today a service worker (`public/sw.js`) covers this, but on the laptop it only works after a one-time browser setup (see "Working without the server" in `front-end.md`). Without that setup, a refresh during a crash shows a browser error until Node is back.

## Idea

The laptop serves its own copy of `public/` with a small static web server, and uses the main PC only for live sync.

| Where | Page comes from | Sync comes from |
|---|---|---|
| Laptop | `http://localhost:3000`, its own copy | Node on the main PC |
| OBS, phones, control page | Node on the main PC, as now | Node on the main PC |

There is still only one codebase: the laptop has a copy of the same `public/` folder.

If Node crashes, a refreshed laptop page still loads, shows its last slide from `localStorage` and works alone. It reconnects when Node is back. The browser setup is no longer needed, because browsers allow service workers on `localhost`.

## What to build

1. **Server address in the page.** `public/js/controls.js` connects to the host the page was loaded from (`location.host`). It should use a `server` parameter when there is one, for example `http://localhost:3000/?server=192.168.1.2:3000`.
2. **Laptop start script**, based on `references/start.cmd`. It starts `static-web-server.exe` with `public/` as its root and opens the address above. The main PC's address is written only here.
3. **Version check.** The server sends its version, and the page shows a small notice if its own is different. Otherwise an outdated copy on the laptop could go unnoticed.

To check first: `references/start.cmd` uses `--http2` without a certificate. That option probably needs one, as in `start-https.cmd`, so it may have to be left out.

## Limits

- After every code change, `public/` must be copied to the laptop again. Hymns, passages and sessions don't need copying.
- Hymn and passage texts still come from Node. The laptop must connect once per session to receive them, so open the page before the service.
- The first time the page is opened from `localhost`, it starts with no saved data. Browsers keep saved data separately for each address.
- The main PC needs a fixed IP address.

## Related idea: restart Node automatically

A start script on the main PC could start Node again if it crashes. The server already saves the current slide in `.state.json`, so most crashes would last only a few seconds.

It must not keep restarting when the session file has mistakes. In that case the server stops on purpose, with exit code 1, and the error must stay visible. An unexpected crash also ends with exit code 1, so the server would need a different code for session mistakes.

This is independent of the laptop change and could be built on its own.

## How to test

1. Open the laptop page while Node is running, and change a few slides.
2. Stop Node and refresh the laptop page. It should load, show the same slide and change slides alone.
3. Start Node again. The page should reconnect, and offer "Follow the others" / "Bring the others here" if it was moved.
4. Change the version on the server only. The laptop should show the notice.
