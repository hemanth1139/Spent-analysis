import { useEffect, useRef, useState } from 'react';
import { formatINR } from '../../utils/format';

interface CountUpNumberProps {
  value: number;
  durationMs?: number;
  noDecimals?: boolean;
  className?: string;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function CountUpNumber({
  value,
  durationMs = 600,
  noDecimals = true,
  className = '',
}: CountUpNumberProps) {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [displayValue, setDisplayValue] = useState<number>(safeTarget);
  const currentRef = useRef<number>(safeTarget);

  useEffect(() => {
    const startVal = currentRef.current === safeTarget ? 0 : currentRef.current;
    if (prefersReducedMotion() || safeTarget === 0) {
      currentRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + (safeTarget - startVal) * eased;
      currentRef.current = next;
      setDisplayValue(next);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        currentRef.current = safeTarget;
        setDisplayValue(safeTarget);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [safeTarget, durationMs]);

  return (
    <span className={`tabular-nums ${className}`.trim()}>
      {formatINR(displayValue, { noDecimals })}
    </span>
  );
}
