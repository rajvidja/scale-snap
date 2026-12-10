export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true
  );
}

/**
 * Only offer daily reminders when the browser supports Notifications for installed web apps.
 * On iOS/iPadOS, Web Push / Notifications require Home Screen standalone installation.
 */
export function supportsInstalledWebAppNotifications(): boolean {
  if (typeof window === 'undefined') return false;
  if (!('Notification' in window)) return false;

  const isIos = /iPhone|iPad|iPod/i.test(window.navigator.userAgent);
  if (isIos && !isStandalonePwa()) {
    return false;
  }

  return 'serviceWorker' in window.navigator || typeof Notification === 'function';
}

export async function triggerDailyReminderIfDue(
  enabled: boolean,
  reminderTime: string
): Promise<void> {
  if (!enabled || !supportsInstalledWebAppNotifications()) return;
  if (Notification.permission !== 'granted') return;

  const [hhStr, mmStr] = reminderTime.split(':');
  const hh = Number.parseInt(hhStr ?? '8', 10);
  const mm = Number.parseInt(mmStr ?? '0', 10);
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0);
  if (now.getTime() < target.getTime()) return;

  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const storageKey = 'scale_snap_last_reminder_day';
  try {
    if (localStorage.getItem(storageKey) === todayKey) return;
    localStorage.setItem(storageKey, todayKey);
  } catch {
    // ignore storage errors
  }

  const title = 'Scale Snap';
  const options: NotificationOptions = {
    body: 'Time to log today’s weight reading.',
    icon: '/icons/icon-192.png',
    tag: `scale-snap-daily-${todayKey}`,
  };

  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg?.showNotification) {
      await reg.showNotification(title, options);
      return;
    }
  } catch {
    // Fall back to Notification constructor
  }

  try {
    new Notification(title, options);
  } catch {
    // Some mobile browsers require ServiceWorkerRegistration.showNotification
  }
}
