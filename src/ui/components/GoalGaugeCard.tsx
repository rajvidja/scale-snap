interface GoalGaugeCardProps {
  title: string;
  targetLabel: string;
  progress: number; // 0..1
  remainingText: string;
  reached: boolean;
}

export function GoalGaugeCard({
  title,
  targetLabel,
  progress,
  remainingText,
  reached,
}: GoalGaugeCardProps) {
  const clamped = Math.max(0, Math.min(1, progress));
  const pct = Math.round(clamped * 100);

  // Semicircle geometry: center (110, 108), radius 78
  const cx = 110;
  const cy = 108;
  const r = 78;
  const arcLen = Math.PI * r;
  const dashOffset = arcLen * (1 - clamped);

  // 19 radial tick marks around the 180-degree semicircle
  const ticks = Array.from({ length: 19 }, (_, idx) => {
    const angle = Math.PI + (idx / 18) * Math.PI;
    const isMajor = idx % 3 === 0;
    const innerR = r + 10;
    const outerR = r + (isMajor ? 18 : 14);
    return {
      x1: cx + innerR * Math.cos(angle),
      y1: cy + innerR * Math.sin(angle),
      x2: cx + outerR * Math.cos(angle),
      y2: cy + outerR * Math.sin(angle),
      isMajor,
    };
  });

  const arcPath = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;

  return (
    <section className="card" aria-label={title}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '6px',
        }}
      >
        <h2 className="t-headline">{title}</h2>
        <span className="t-footnote t-secondary t-numeric">{targetLabel}</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <svg
          viewBox="0 0 220 124"
          width="220"
          height="124"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${title}: ${pct}% complete, ${remainingText}`}
          style={{ overflow: 'visible', maxWidth: '100%' }}
        >
          {/* Tick marks */}
          {ticks.map((t, idx) => (
            <line
              key={idx}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke="var(--label-muted)"
              strokeWidth={t.isMajor ? 2 : 1.25}
              strokeLinecap="round"
              opacity={t.isMajor ? 0.65 : 0.4}
            />
          ))}

          {/* Gray semicircle track */}
          <path
            d={arcPath}
            fill="none"
            stroke="var(--fill)"
            strokeWidth={14}
            strokeLinecap="round"
          />

          {/* Dark filled arc */}
          <path
            d={arcPath}
            fill="none"
            stroke="var(--label)"
            strokeWidth={14}
            strokeLinecap="round"
            strokeDasharray={arcLen}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 0.45s cubic-bezier(0.32, 0.72, 0, 1)' }}
          />

          {/* Center percentage */}
          <text
            x={cx}
            y={cy - 18}
            textAnchor="middle"
            fill="var(--label)"
            style={{
              fontSize: '30px',
              fontWeight: 800,
              fontFamily: 'var(--font)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {pct}%
          </text>
          <text
            x={cx}
            y={cy + 2}
            textAnchor="middle"
            fill="var(--label-2)"
            style={{
              fontSize: '13px',
              fontWeight: 600,
              fontFamily: 'var(--font)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {reached ? 'Goal reached' : remainingText}
          </text>
        </svg>
      </div>
    </section>
  );
}
