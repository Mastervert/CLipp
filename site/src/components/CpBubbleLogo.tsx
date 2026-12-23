import React, { useId } from 'react'

interface CpBubbleLogoProps {
  size?: number
  bounceTrigger?: number
}

export function CpBubbleLogo({
  size = 44,
  bounceTrigger = 0
}: CpBubbleLogoProps): React.JSX.Element {
  const gradientId = useId()

  return (
    <span
      className="group relative inline-flex items-center justify-center flex-shrink-0 select-none"
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 56 56"
        fill="none"
        aria-hidden="true"
        className="w-full h-full overflow-visible drop-shadow-[0_4px_10px_rgba(37,99,235,0.34)]"
      >
        <defs>
          <linearGradient
            id={gradientId}
            x1="6"
            y1="6"
            x2="50"
            y2="50"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="var(--accent-bubble-start)" />
            <stop offset="100%" stopColor="var(--accent-bubble-end)" />
          </linearGradient>
        </defs>
        <path
          d="M17 7h22c6.627 0 12 5.373 12 12v13c0 6.627-5.373 12-12 12H23.2l-8.1 5.9c-1.15.84-2.72-.18-2.42-1.57l1.22-5.65C8.76 41.04 5 36.88 5 32V19C5 12.373 10.373 7 17 7Z"
          fill={`url(#${gradientId})`}
        />
      </svg>
      <span
        key={bounceTrigger}
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center pb-[10%] gap-[1.5px] font-extrabold text-ink-on-accent leading-none tracking-tight"
        style={{ fontSize: Math.round(size * 0.36) }}
      >
        <span className={bounceTrigger > 0 ? 'cp-bounce-c cp-bounce-c-active' : 'cp-bounce-c'}>
          C
        </span>
        <span className={bounceTrigger > 0 ? 'cp-bounce-p cp-bounce-p-active' : 'cp-bounce-p'}>
          P
        </span>
      </span>
    </span>
  )
}
