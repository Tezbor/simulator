// All posters of the billboards side by side, for development only: /lab-ads.html, with ?bare=1 as they look without the picture pack.
import '@fontsource-variable/montserrat';
import { ADS, paintAd, posterKit } from '../engine/ads';

const kit = await posterKit(), bare = new URLSearchParams(location.search).has('bare');
if (bare) kit.pics.clear();
const all = ADS.map((ad) => {
  const c = document.createElement('canvas');
  c.width = 820; c.height = 410;
  paintAd(c.getContext('2d')!, ad, 0, 0, 820, 410, kit);
  document.body.append(c);
  return c;
});
(window as unknown as { __ads: unknown }).__ads = {
  /** posters `from` … as one picture, handed to the receiver on this machine */
  async sheet(name: string, from: number, n: number, cols = 3, w = 480): Promise<number> {
    const c = document.createElement('canvas'), h = w / 2;
    c.width = cols * (w + 6); c.height = Math.ceil(n / cols) * (h + 6);
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    all.slice(from, from + n).forEach((q, i) => g.drawImage(q, (i % cols) * (w + 6), Math.floor(i / cols) * (h + 6), w, h));
    const b = (await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.9)))!;
    await fetch('http://127.0.0.1:5999/' + name, { method: 'POST', mode: 'no-cors', body: new Blob([b], { type: 'text/plain' }) });
    return b.size;
  },
};
