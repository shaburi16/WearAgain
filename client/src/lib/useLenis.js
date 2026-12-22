import { useEffect, useRef } from 'react';
import Lenis from 'lenis';
import { prefersReducedMotion } from './hooks.js';

/**
 * Lenis smooth scrolling for the public marketing site.
 * Automatically disabled when the visitor prefers reduced motion.
 * Returns a ref to the Lenis instance so callers can `scrollTo` targets.
 */
export function useLenis(enabled = true) {
  const lenisRef = useRef(null);

  useEffect(() => {
    if (!enabled || prefersReducedMotion()) return undefined;
    const lenis = new Lenis({ duration: 1.1, smoothWheel: true, wheelMultiplier: 0.95, touchMultiplier: 1.4 });
    lenisRef.current = lenis;
    let raf;
    const loop = (time) => {
      lenis.raf(time);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [enabled]);

  return lenisRef;
}
