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
      aria-label="RupeeLog logo"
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
