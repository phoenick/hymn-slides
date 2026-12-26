import { startPage } from './controls.js';
import { setupMenu } from './menu.js';
import { currentItem, currentSlide } from './deckState.js';
import fitty from './vendor/fitty.js';

const slideEl = document.getElementById('slide');
const slideContentEl = document.getElementById('slideContent');
const appEl = document.getElementById('app');
const setTitleEl = document.getElementById('setTitle');
const collapseBtn = document.getElementById('collapseBtn');

// OBS uses /?controls=0: the slide only, no buttons.
const viewOnly = new URLSearchParams(location.search).get('controls') === '0';
document.body.classList.toggle('view-only', viewOnly);

const MIN_SIZE = 16;
// Resize is handled by us (see below), not fitty's own listener: fitty's
// built-in resize recalculation only knows about width and would fight
// with constrainToHeight()'s font-size overrides.
const FITTY_OPTIONS = { minSize: MIN_SIZE, maxSize: 512, multiLine: true, observeWindow: false };
let fitInstance = fitty(slideContentEl, FITTY_OPTIONS);

function appendLines(parent, text) {
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    if (i > 0) parent.append(document.createElement('br'));
    parent.append(document.createTextNode(line));
  });
}

// fitty only sizes text to fill available width; it has no notion of
// vertical space, so a tall multi-line slide can still overflow .slide's
// height. Shrink further if that happens.
//
// scrollHeight doesn't scale linearly with font-size (e.g. the h2's
// margin-bottom is a fixed rem value), so one scaled guess can still
// overflow. Re-measure and repeat until it fits or we hit MIN_SIZE.
function constrainToHeight() {
  const style = getComputedStyle(slideEl);
  const paddingY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  const available = slideEl.clientHeight - paddingY;

  for (let i = 0; i < 10; i++) {
    const needed = slideContentEl.scrollHeight;
    if (needed <= available) return;

    const currentSize = parseFloat(getComputedStyle(slideContentEl).fontSize);
    if (currentSize <= MIN_SIZE) return;

    const newSize = Math.max(MIN_SIZE, currentSize * (available / needed));
    slideContentEl.style.fontSize = `${newSize}px`;
  }
}

// constrainToHeight() overrides fitty's computed font-size, which would
// desync fitty's internal tracking from the actual DOM and corrupt its
// calculation next time. Recreate the instance each time so it always
// measures fresh instead of trusting stale internal state.
function fit() {
  fitInstance.unsubscribe();
  fitInstance = fitty(slideContentEl, FITTY_OPTIONS);
  fitInstance.fit({ sync: true });
  constrainToHeight();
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

  fit();
}

let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (slideContentEl.hasChildNodes()) fit(); }, 100);
});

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
  if (slideContentEl.hasChildNodes()) fit(); // the slide area changed size
});

let connection;
const page = startPage({
  name: viewOnly ? 'obs' : 'slides',
  viewOnly,
  onChange: (conn) => {
    connection = conn;
    // Colours the arrow, so trouble is noticed with the controls hidden too
    appEl.classList.toggle('attention', conn.status !== 'online');
    const { session, pos } = conn.view;
    setTitleEl.textContent = setTitleEl.title = currentItem(session, pos)?.title ?? '';
    render(conn.view);
  },
});

if (!viewOnly) setupMenu(document.getElementById('menu'), document.getElementById('counter'), page, () => connection.view);
