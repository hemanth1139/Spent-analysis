interface AppLogoProps {
  className?: string;
}

export function AppLogo({ className = 'h-8 w-8 rounded-lg' }: AppLogoProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`fx-btn-primary pointer-events-none select-none ${className}`}
      role="img"
      aria-label="RupeeLog logo"
    >
      <text
        x="24"
        y="32.5"
        textAnchor="middle"
        fontFamily="var(--font-sans)"
        fontSize="26"
        fontWeight="700"
        fill="currentColor"
      >
        ₹
      </text>
    </svg>
  );
}
