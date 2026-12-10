function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function hapticTap(): void {
  if (prefersReducedMotion()) return;
  navigator.vibrate?.(10);
}

export function hapticSuccess(): void {
  if (prefersReducedMotion()) return;
  navigator.vibrate?.([12, 36, 18]);
}

export function hapticWarning(): void {
  if (prefersReducedMotion()) return;
  navigator.vibrate?.([20, 40, 20]);
}
