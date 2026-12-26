export class SlideDeck {
  constructor(slides) {
    this.slides = slides;
    this.index = 0;
  }

  get current() {
    return this.slides[this.index];
  }

  get atStart() {
    return this.index === 0;
  }

  get atEnd() {
    return this.index === this.slides.length - 1;
  }

  next() {
    if (!this.atEnd) this.index += 1;
    return this.current;
  }

  prev() {
    if (!this.atStart) this.index -= 1;
    return this.current;
  }
}
