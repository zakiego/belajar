// The Belajar mark: a hand-drawn notebook, white on the dark tile, drawn on a 32 grid.
// The header, favicon, touch icon and share cards all draw it from here.
const PATH =
  "M10.2 5.6C15.46 6.07 20.74 5.57 26 5.8C26.33 12.67 25.71 19.53 25.8 26.4C20.54 25.93 15.26 26.43 10 26.2C9.73 19.06 10.43 11.94 10.4 4.8" +
  "M6.4 10.8C6 8.2 10.6 7.5 12.8 9.2M6.4 15.2C6 12.6 10.6 11.9 12.8 13.6M6.4 19.6C6 17 10.6 16.3 12.8 18M6.4 24C6 21.4 10.6 20.7 12.8 22.4" +
  "M15.4 12.4C17.81 12.63 20.2 12.15 22.6 12.2M15.4 17.4C17.26 17.07 19.14 17.45 21 17.3";

const INK = "#f7f8f8"; // --text
const TILE = "#141516"; // --l2

const strokes = (color: string) =>
  `<path d="${PATH}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;

// Inline in a page, drawn in the current text color.
export const markSvg = () => `<svg viewBox="0 0 32 32" aria-hidden="true">${strokes("currentColor")}</svg>`;

// The mark alone in white, for the share card.
export const inkSvg = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${strokes(INK)}</svg>`;

// The mark on its tile, for the favicon and touch icon.
export const tileSvg = ({ size, radius = 0 }: { size?: number; radius?: number } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg"${size ? ` width="${size}" height="${size}"` : ""} viewBox="0 0 32 32"><rect width="32" height="32" rx="${radius}" fill="${TILE}"/>${strokes(INK)}</svg>`;
