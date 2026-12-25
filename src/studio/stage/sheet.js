// Several pictures of a stage in one, each with its name on it: what a module's look gives an AI agent, which sees more in one picture of four sides than in four of one.

/** Words on a dark ground, their middle at x, y. */
export function note(/** @type {CanvasRenderingContext2D} */ g, /** @type {string} */ words, /** @type {number} */ x, /** @type {number} */ y, high = 18) {
  const w = g.measureText(words).width + 8;
  g.fillStyle = 'rgba(12,16,22,.72)'; g.fillRect(x - w / 2, y - high / 2, w, high); g.fillStyle = '#fff'; g.fillText(words, x, y + 0.5);
}

/**
 * A sheet for pictures of width by height each, up to four in a row.
 * → { put(canvas, i, over): the stage's picture in its place, with its name; over: (g) => what else is drawn on it, picture(): the whole as a PNG in base64 }
 */
export function pictureSheet(/** @type {string[]} */ names, /** @type {number} */ width, /** @type {number} */ height) {
  const n = names.length, across = Math.min(4, n > 4 ? Math.ceil(n / 2) : n), sheet = document.createElement('canvas');
  sheet.width = width * across; sheet.height = height * Math.ceil(n / across);
  const g = /** @type {CanvasRenderingContext2D} */ (sheet.getContext('2d'));
  g.fillStyle = '#e9ebee'; g.fillRect(0, 0, sheet.width, sheet.height);
  return {
    put(/** @type {CanvasImageSource} */ canvas, /** @type {number} */ i, /** @type {((g: CanvasRenderingContext2D) => void) | null} */ over = null) {
      g.save(); g.translate((i % across) * width, Math.floor(i / across) * height); g.beginPath(); g.rect(0, 0, width, height); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(canvas, 0, 0, width, height);
      over?.(g);
      g.font = '600 13px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; note(g, names[i], 10 + g.measureText(names[i]).width / 2, 15); g.restore();
    },
    picture: () => sheet.toDataURL('image/png').split(',')[1],
  };
}
