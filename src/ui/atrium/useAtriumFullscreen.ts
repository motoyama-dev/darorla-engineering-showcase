import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';

export type DisplayMode = 'window' | 'fullscreen' | 'immersive';

export function useAtriumFullscreen(app: RefObject<HTMLDivElement | null>, stop: () => void) {
  const [mode, setMode] = useState<DisplayMode>('window');
  const [requesting, setRequesting] = useState(false);
  const current = useRef<DisplayMode>('window');
  const pending = useRef<{ scroll: number } | null>(null);
  const resumeAt = useRef<number | null>(null);

  const change = useCallback((next: DisplayMode, position?: number) => {
    if (current.current === next) return;
    resumeAt.current = position ?? (current.current === 'window' ? window.scrollY : app.current?.scrollTop ?? 0);
    current.current = next;
    stop();
    setMode(next);
  }, [app, stop]);

  useLayoutEffect(() => {
    if (resumeAt.current === null) return;
    const top = resumeAt.current;
    resumeAt.current = null;
    if (mode === 'window') window.scrollTo({ top, behavior: 'instant' });
    else app.current?.scrollTo({ top, behavior: 'instant' });
  }, [app, mode]);

  const settle = useCallback(() => {
    const request = pending.current;
    if (document.fullscreenElement === app.current && app.current) change('fullscreen', request?.scroll);
    else if (current.current === 'fullscreen') change('window');
    if (request && document.fullscreenElement === app.current) {
      pending.current = null;
      setRequesting(false);
    }
  }, [app, change]);

  const fallback = useCallback(() => {
    const request = pending.current;
    if (!request) return;
    pending.current = null;
    setRequesting(false);
    if (document.fullscreenElement === app.current && app.current) change('fullscreen', request.scroll);
    else change('immersive', request.scroll);
  }, [app, change]);

  useLayoutEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || current.current !== 'immersive') return;
      if (app.current?.querySelector('dialog[open], .settings[open]')) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return;
      change('window');
    }
    document.addEventListener('fullscreenchange', settle);
    document.addEventListener('fullscreenerror', fallback);
    window.addEventListener('keydown', escape);
    return () => {
      pending.current = null;
      document.removeEventListener('fullscreenchange', settle);
      document.removeEventListener('fullscreenerror', fallback);
      window.removeEventListener('keydown', escape);
    };
  }, [app, settle, fallback, change]);

  function toggle() {
    const element = app.current;
    if (!element || pending.current) return;
    if (document.fullscreenElement === element) {
      void document.exitFullscreen().catch(settle);
      return;
    }
    if (current.current === 'immersive') {
      change('window');
      return;
    }
    const request = { scroll: window.scrollY };
    pending.current = request;
    if (!document.fullscreenEnabled || typeof element.requestFullscreen !== 'function') {
      fallback();
      return;
    }
    setRequesting(true);
    // Keep this call in the trusted button event. The browser validates user activation.
    try {
      void element.requestFullscreen().then(() => {
        if (pending.current !== request) return;
        if (document.fullscreenElement === element) settle();
        else fallback();
      }, () => { if (pending.current === request) fallback(); });
    } catch {
      fallback();
    }
  }

  const scrollToStart = useCallback(() => {
    if (current.current === 'window') window.scrollTo({ top: 0, behavior: 'instant' });
    else app.current?.scrollTo({ top: 0, behavior: 'instant' });
  }, [app]);

  return { mode, requesting, toggle, scrollToStart };
}
