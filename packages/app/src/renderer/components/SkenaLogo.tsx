import { useId } from 'react';

interface SkenaLogoProps {
  size?: number;
}

export function SkenaLogo({ size = 24 }: SkenaLogoProps) {
  const gradId = useId();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1024 1024"
      width={size}
      height={size}
      fill="none"
      aria-label="Skena logo"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="0"
          y1="0"
          x2="1024"
          y2="1024"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#F1F5F9" />
        </linearGradient>
      </defs>
      <rect
        x="24"
        y="24"
        width="976"
        height="976"
        rx="212"
        fill={`url(#${gradId})`}
        stroke="#CBD5E1"
        strokeWidth="18"
      />
      <g transform="translate(512 512) scale(3.05) translate(-255 -231)">
        <path d="M 232 158 L 308 158 L 290 180 L 214 180 Z" fill="#12B76A" />
        <path
          d="M 212 158 L 232 158 L 198 198 Q 190 210 200 222 L 252 284 Q 256 292 248 298 Q 242 302 236 296 L 178 232 Q 160 210 178 186 Z"
          fill="#0B1B3B"
        />
        <path d="M 232 198 L 256 222 L 354 130 L 256 264 L 214 220 Z" fill="#0B1B3B" />
        <path
          d="M 290 230 L 308 212 L 342 246 L 256 332 L 194 270 L 228 270 L 256 298 L 308 246 Z"
          fill="#0B1B3B"
        />
        <line
          x1="194"
          y1="248"
          x2="162"
          y2="280"
          stroke="#0B1B3B"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <circle cx="154" cy="288" r="18" fill="#0B1B3B" />
        <circle cx="154" cy="288" r="8" fill="#12B76A" />
        <line
          x1="322"
          y1="230"
          x2="348"
          y2="204"
          stroke="#0B1B3B"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <circle cx="356" cy="196" r="18" fill="#0B1B3B" />
        <circle cx="356" cy="196" r="8" fill="#12B76A" />
      </g>
    </svg>
  );
}
