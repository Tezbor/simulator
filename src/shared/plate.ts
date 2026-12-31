// A number plate as issued in Uzbekistan, painted on a canvas: the region, the number, the flag and two letters.

/** Paints one at (x, y), w × h; the real ones are 520 × 112 mm. `text` is "01 A 123 BC" or "01 123 ABC". */
export function paintPlate(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, text: string): void {
  const k = h / 36, m = /^(\d\d) (.+)$/.exec(text), region = m?.[1] ?? '01', rest = m?.[2] ?? text;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  w /= k; h = 36;
  g.fillStyle = '#16171a';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#fbfbf8';
  g.fillRect(2, 2, w - 4, h - 4);
  g.fillStyle = '#16171a';
  g.fillRect(35, 2, 2, h - 4);
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.font = 'bold 23px "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
  g.fillText(region, 19, h / 2 + 1, 28);
  g.font = 'bold 26px "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
  g.fillText(rest, 37 + (w - 37 - 22) / 2, h / 2 + 1, w - 37 - 28);
  // the flag and the country letters at the right-hand end
  const fx = w - 21, fy = 6;
  g.fillStyle = '#0099b5'; g.fillRect(fx, fy, 16, 4);
  g.fillStyle = '#ffffff'; g.fillRect(fx, fy + 4, 16, 3);
  g.fillStyle = '#ce1126'; g.fillRect(fx, fy + 4, 16, 0.6); g.fillRect(fx, fy + 6.4, 16, 0.6);
  g.fillStyle = '#1eb53a'; g.fillRect(fx, fy + 7, 16, 4);
  g.fillStyle = '#0f7f8f';
  g.font = 'bold 11px Arial, sans-serif';
  g.fillText('UZ', fx + 8, h - 9, 16);
  g.restore();
}

/** One as a picture for the page. */
export function plateCanvas(text: string, cls = 'plate'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.className = cls;
  c.width = 520; c.height = 112;
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', text);
  paintPlate(c.getContext('2d')!, 0, 0, 520, 112, text);
  return c;
}
