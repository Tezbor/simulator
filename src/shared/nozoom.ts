// The page never grows. Two thumbs on the wheel and the pedals, or two fingers on the front page, look like a pinch to an
// iPhone, which does not listen to user-scalable=no: everything was four times too big, and many found no way back.
// (base.css says the same with touch-action. An iPhone lets no page set its own size back, so it must not begin at all.)
export function keepSize(): void {
  const v = window.visualViewport, root = document.documentElement, big = (): boolean => !!v && v.scale > 1.03;
  // if it is enlarged all the same, his fingers must be able to make it small again: then nothing is held back
  const stop = (e: Event): void => { if (!big() && e.cancelable) e.preventDefault(); };
  for (const k of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(k, stop, { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) stop(e); }, { passive: false });
  const look = (): void => { root.classList.toggle('grown', big()); };
  v?.addEventListener('resize', look);
  look();
}
