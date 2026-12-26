import { startPage } from './controls.js';
import { setupMenu } from './menu.js';
import { currentItem, currentSlide, DEFAULT_SIZE } from './deckState.js';
import { fitText } from './fit.js';

const slideEl = document.getElementById('slide');
const slideContentEl = document.getElementById('slideContent');
const appEl = document.getElementById('app');
const setTitleEl = document.getElementById('setTitle');
const collapseBtn = document.getElementById('collapseBtn');

// OBS uses /?controls=0: the slide only, no buttons.
const viewOnly = new URLSearchParams(location.search).get('controls') === '0';
document.body.classList.toggle('view-only', viewOnly);

function appendLines(parent, text) {
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    if (i > 0) parent.append(document.createElement('br'));
    parent.append(document.createTextNode(line));
  });
}

function render({ session, pos }) {
  const slide = currentSlide(session, pos);

  slideEl.classList.toggle('blank', pos.blank);
  slideContentEl.replaceChildren();
  if (!slide) return;

  if (slide.title) {
    const heading = document.createElement('h2');
    heading.textContent = slide.title;
    slideContentEl.append(heading);
  }
  const text = document.createElement('div');
  appendLines(text, slide.body);
  slideContentEl.append(text);

  fitText(slideEl, slideContentEl);
}

// The slide area changes size with the window and with the control bar
new ResizeObserver(() => fitText(slideEl, slideContentEl)).observe(slideEl);

// The control bar can retract to a small arrow; this is remembered.
const COLLAPSED_KEY = 'hymn-slides:slides:collapsed';

function setCollapsed(collapsed) {
  appEl.classList.toggle('collapsed', collapsed);
  collapseBtn.textContent = collapsed ? '▴' : '▾';
  collapseBtn.title = collapsed ? 'Show controls' : 'Hide controls';
  collapseBtn.setAttribute('aria-label', collapseBtn.title);
  collapseBtn.setAttribute('aria-expanded', !collapsed);
}

let startCollapsed = false;
try {
  startCollapsed = localStorage.getItem(COLLAPSED_KEY) === '1';
} catch { /* storage unavailable: start expanded */ }
setCollapsed(startCollapsed);

collapseBtn.addEventListener('click', () => {
  const collapsed = !appEl.classList.contains('collapsed');
  setCollapsed(collapsed);
  try {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch { /* still works until the page is refreshed */ }
});

let connection;
const page = startPage({
  name: viewOnly ? 'obs' : 'slides',
  viewOnly,
  // in vmin, like the ideal size
  shownSize: () => parseFloat(getComputedStyle(slideContentEl).fontSize) / Math.min(innerWidth, innerHeight) * 100,
  onChange: (conn) => {
    connection = conn;
    // Colours the arrow, so trouble is noticed with the controls hidden too
    appEl.classList.toggle('attention', conn.status !== 'online');
    const { session, pos } = conn.view;
    setTitleEl.textContent = setTitleEl.title = currentItem(session, pos)?.title ?? '';
    appEl.style.setProperty('--slide-size', `${pos.size ?? DEFAULT_SIZE}vmin`);
    render(conn.view);
  },
});

if (!viewOnly) setupMenu(document.getElementById('menu'), document.getElementById('counter'), page, () => connection.view);
