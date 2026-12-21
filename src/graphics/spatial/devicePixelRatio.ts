export function watchDevicePixelRatio(change: (dpr: number) => void) {
  let query: MediaQueryList;
  function listen() {
    query?.removeEventListener('change', listen);
    const density = window.devicePixelRatio || 1;
    query = window.matchMedia(`(resolution: ${density}dppx)`);
    query.addEventListener('change', listen);
    change(density);
  }
  listen();
  return () => query.removeEventListener('change', listen);
}
