import { roundTo } from '../../data/metrics';

interface DirectionalBadgeProps {
  delta: number | null;
  unitLabel: string;
  contextLabel: string;
  /** True for weight / body fat / fat mass (going down = green). */
  downIsGood?: boolean;
  /** Render inline text without pill background when desired. */
  variant?: 'pill' | 'inline';
}

export function DirectionalBadge({
  delta,
  unitLabel,
  contextLabel,
  downIsGood = true,
  variant = 'pill',
}: DirectionalBadgeProps) {
  if (delta == null || !Number.isFinite(delta)) {
    return null;
  }

  const rounded = roundTo(delta, 1);
  const absVal = Math.abs(rounded).toFixed(1);

  if (Math.abs(rounded) < 0.05) {
    const cls = variant === 'inline' ? 'trend-inline trend-inline--neutral' : 'delta-pill delta-pill--neutral';
    return (
      <span className={cls} aria-label={`No change ${contextLabel}`}>
        <span aria-hidden="true">—</span>
        <span>
          0.0 {unitLabel} {contextLabel}
        </span>
      </span>
    );
  }

  const isDown = rounded < 0;
  const arrow = isDown ? '↘' : '↗';
  const sign = isDown ? '-' : '+';
  const directionWord = isDown ? 'Down' : 'Up';
  const isGood = downIsGood ? isDown : !isDown;
  const cls =
    variant === 'inline'
      ? `trend-inline ${isGood ? 'trend-inline--good' : 'trend-inline--bad'}`
      : `delta-pill ${isGood ? 'delta-pill--good' : 'delta-pill--bad'}`;

  return (
    <span
      className={cls}
      aria-label={`${directionWord} ${absVal} ${unitLabel} ${contextLabel}`}
    >
      <span aria-hidden="true">{arrow}</span>
      <span>
        {sign}
        {absVal} {unitLabel} {contextLabel}
      </span>
    </span>
  );
}
