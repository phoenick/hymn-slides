# Hymn Slides

Shows hymn lyrics and Bible passages on the church projector and in the OBS live stream, always on the same slide.

## Start

On the main PC, in this folder:

```
npm install     (first time only)
npm start
```

Leave the window open. It prints the addresses to use, and a warning if a hymn or passage is missing. Needs Node.js 21 or newer.

The first time, Windows may ask about the firewall: allow Node on **private** networks, or other devices can't connect.

## Addresses

| Page | On the main PC | On other devices |
|---|---|---|
| **Slides with controls**, for the projector laptop | `http://localhost:3000/` | `http://<server-ip>:3000/` |
| **Slides only**, for the OBS browser source | `http://localhost:3000/?controls=0` | `http://<server-ip>:3000/?controls=0` |
| **Control page**, for an OBS dock, phone or any PC | `http://localhost:3000/control.html` | `http://<server-ip>:3000/control.html` |

`<server-ip>` is the main PC's address on the local network, for example `192.168.1.2`. If `npm start` prints several, use the one that starts like the other devices' addresses.

All pages follow each other: a change on one appears on all of them.

## OBS

- **Slides:** add a Browser source with the "Slides only" address, and give it equal width and height, such as 1080 x 1080. The background is transparent.
- **Controls:** in Docks > Custom Browser Docks, add the control page's address.
- **After an update of the program:** open the Browser source's properties and press "Refresh cache of current page".

## Controls

| Action | How |
|---|---|
| Next / previous slide | buttons, arrow keys, PageUp / PageDown, or a clicker |
| Choose a hymn or the passage | right-click on the slide page, or the list on the control page |
| Choose a slide | click the counter (`1 / 6`) on the slide page, or the list on the control page |
| Hide the slide without losing the place | **Blank**, or the `B` key |
| Change the text size on all pages | **A−** / **A+** |
| Show edits made to the text files | **Reload** |
| Prevent accidental clicks on this device | **Lock** |
| Hide the control bar | the small arrow at the bottom right of the slide page |

Most of these buttons are icons; hover over one to see what it does.

## If the connection drops

An open page keeps working by itself and reconnects on its own. If you changed slides on it in the meantime, it asks whether to **Follow the others** or **Bring the others here**.

Don't refresh a page while the server is down, unless that device has been set up for it (see [front-end.md](front-end.md)).

## More

- [front-end.md](front-end.md): how to write hymn, passage and session files, and how the program is organised
- [docs/standalone-laptop.md](docs/standalone-laptop.md): an idea for making the laptop independent of the main PC
