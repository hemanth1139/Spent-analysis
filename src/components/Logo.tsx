interface AppLogoProps {
  className?: string;
}

export function AppLogo({ className = 'h-9 w-9' }: AppLogoProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="14" fill="#0F5C45" />
      <circle cx="50" cy="14" r="5" fill="#F2B134" />
      <text
        x="31"
        y="45"
        textAnchor="middle"
        fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
        fontSize="34"
        fontWeight="700"
        fill="#FFFFFF"
      >
        ₹
      </text>
    </svg>
  );
}

interface BrandLockupProps {
  className?: string;
}

export function BrandLockup({ className = '' }: BrandLockupProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-2 md:gap-2.5 whitespace-nowrap ${className}`.trim()}
    >
      <AppLogo className="h-7 w-7 shrink-0 md:h-[34px] md:w-[34px]" />
      <span className="inline-flex items-baseline text-[18px] leading-none tracking-[-0.03em] md:text-[21px]">
        <span className="font-extrabold text-fg">Rupee</span>
        <span className="relative inline-block font-semibold text-primary">
          Log
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 -bottom-[3px] h-[3px] w-full origin-left scale-x-[0.72] rounded-full bg-accent-bar transition-transform duration-220 ease-out md:group-hover:scale-x-100 motion-reduce:transition-none"
          />
        </span>
      </span>
    </span>
  );
}
