import '@testing-library/jest-dom/vitest'

// jsdom has no pointer capture and no layout
if (!HTMLElement.prototype.setPointerCapture) {
  HTMLElement.prototype.setPointerCapture = () => {}
  HTMLElement.prototype.releasePointerCapture = () => {}
}
