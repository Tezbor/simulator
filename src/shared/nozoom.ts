// Two thumbs on the wheel and the pedals look like a pinch to an iPhone, which does not listen to user-scalable=no: the
// page grew, and there was no way back while driving. Inside a game the page keeps its size; elsewhere it may be enlarged.
export function keepSize(game: () => boolean): void {
  const stop = (e: Event): void => { if (game() && e.cancelable) e.preventDefault(); };
  for (const k of ['gesturestart', 'gesturechange']) document.addEventListener(k, stop, { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) stop(e); }, { passive: false });
  // whatever enlarged it all the same (two quick taps, the browser of another app): put it back
  const v = window.visualViewport, meta = document.querySelector<HTMLMetaElement>('meta[name=viewport]');
  if (!v || !meta) return;
  const usual = meta.content;
  let last = 0;
  v.addEventListener('resize', () => {
    if (v.scale < 1.04 || !game() || Date.now() - last < 800) return;
    last = Date.now();
    meta.content = usual.replace('maximum-scale=1', 'maximum-scale=1.001, minimum-scale=1');
    setTimeout(() => { meta.content = usual; window.scrollTo(0, 0); }, 60);
  });
}
