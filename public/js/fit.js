// Returns the largest size up to `max` for which fits(size) is true.
export function largestFitting(max, fits) {
  if (fits(max)) return max;
  let low = 0;
  let high = max;
  while (high - low > 0.1) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
}

// The next smaller ideal size. If the slide is already shown below the ideal
// (too much text), goes far enough for the change to be visible.
export function nextSmaller(ideal, shown, step) {
  if (shown >= ideal) return ideal - step;
  return Math.min(ideal - step, Math.floor((shown - 0.1) / step) * step);
}

// Slides use the ideal size from the CSS (--slide-size). Only if the text,
// wrapped lines included, is taller than the slide, it is made just small
// enough to fit.
export function fitText(slideEl, contentEl) {
  contentEl.style.fontSize = '';
  const ideal = parseFloat(getComputedStyle(contentEl).fontSize);
  const available = slideEl.getBoundingClientRect().height;

  const size = largestFitting(ideal, (candidate) => {
    contentEl.style.fontSize = `${candidate}px`;
    return contentEl.getBoundingClientRect().height <= available;
  });
  // At the ideal size, leave it to the CSS
  contentEl.style.fontSize = size === ideal ? '' : `${size}px`;
}
