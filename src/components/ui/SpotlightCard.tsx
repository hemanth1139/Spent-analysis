import type { HTMLAttributes, PointerEvent, ReactNode } from 'react';

interface SpotlightCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  variant?: 'default' | 'hero';
  interactive?: boolean;
}

export function SpotlightCard({
  children,
  variant = 'default',
  interactive = false,
  className = '',
  onPointerMove,
  ...rest
}: SpotlightCardProps) {
  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && variant === 'default') {
      const rect = e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
    }
    onPointerMove?.(e);
  };

  const baseClass =
    variant === 'hero'
      ? 'fx-hero-card'
      : `fx-card${interactive ? ' fx-card-interactive' : ''}`;

  return (
    <div
      onPointerMove={handlePointerMove}
      className={`${baseClass} ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
}
