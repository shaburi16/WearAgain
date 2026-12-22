import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../lib/hooks.js';
import { number } from '../lib/format.js';

/** Number that animates from 0 when it scrolls into view. */
export default function CountUp({ value = 0, duration = 1700, suffix = '', prefix = '', className = '', format = true }) {
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(0);
  const ref = useRef(null);
  const started = useRef(false);

  useEffect(() => {
    setDisplay(0);
    started.current = false;
  }, [target]);

  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      setDisplay(target);
      return undefined;
    }
    let raf = null;
    const run = () => {
      if (started.current) return;
      started.current = true;
      const t0 = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        setDisplay(Math.round(target * eased));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          run();
          io.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    io.observe(node);
    return () => {
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [target, duration]);

  return (
    <span ref={ref} className={className}>
      {prefix}
      {format ? number(display) : display}
      {suffix}
    </span>
  );
}
