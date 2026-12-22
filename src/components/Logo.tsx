interface AppLogoProps {
  className?: string;
}

export function AppLogo({ className = 'h-8 w-8' }: AppLogoProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="App logo"
    >
      <defs>
        <linearGradient id="goldGrad" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F6D77A" />
          <stop offset="45%" stopColor="#D4AF37" />
          <stop offset="100%" stopColor="#A97E1F" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="12" fill="#0B0B0D" />
      <rect
        x="1.5"
        y="1.5"
        width="45"
        height="45"
        rx="10.5"
        stroke="url(#goldGrad)"
        strokeWidth="1.5"
      />
      <text
        x="24"
        y="31"
        textAnchor="middle"
        fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
        fontSize="24"
        fontWeight="700"
        fill="url(#goldGrad)"
      >
        ₹
      </text>
    </svg>
  );
}
