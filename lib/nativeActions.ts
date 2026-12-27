import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

/**
 * Mengirim / menjadwalkan pengingat tugas.
 * - Di HP Android (Capacitor): muncul sebagai notifikasi native.
 * - Di Browser Web: memakai alert/Notification API jika diizinkan.
 */
export async function scheduleTaskReminder(title: string, notes: string, delaySeconds = 5) {
  const body = notes.trim() || 'Waktunya mengerjakan tugas ini!';

  if (Capacitor.isNativePlatform()) {
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') {
      throw new Error('Izin notifikasi ditolak di pengaturan HP.');
    }

    const id = Math.floor(Date.now() % 2147483647);
    const scheduleAt = new Date(Date.now() + delaySeconds * 1000);

    await LocalNotifications.schedule({
      notifications: [
        {
          id,
          title: `Pengingat Tugas: ${title}`,
          body,
          schedule: { at: scheduleAt },
        },
      ],
    });
    return `Pengingat dijadwalkan untuk ${delaySeconds} detik lagi di HP.`;
  }

  // Fallback jika dibuka lewat browser laptop/web
  if (typeof window !== 'undefined' && 'Notification' in window) {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      setTimeout(() => {
        new Notification(`Pengingat Tugas: ${title}`, { body });
      }, delaySeconds * 1000);
      return `Pengingat browser akan muncul dalam ${delaySeconds} detik.`;
    }
  }

  throw new Error('Izinkan notifikasi di browser/HP untuk memakai fitur pengingat.');
}

/**
 * Membuka Google Calendar dengan detail tugas yang sudah terisi otomatis
 * (berfungsi baik di Web maupun di Android).
 */
export function openInGoogleCalendar(title: string, notes: string) {
  const start = new Date(Date.now() + 60 * 60 * 1000); // 1 jam dari sekarang
  const end = new Date(start.getTime() + 60 * 60 * 1000); // durasi 1 jam

  const formatGCalDate = (date: Date) =>
    date.toISOString().replace(/-|:|\.\d{3}/g, '');

  const url = new URL('https://calendar.google.com/calendar/render');
  url.searchParams.set('action', 'TEMPLATE');
  url.searchParams.set('text', title);
  url.searchParams.set('details', notes || 'Tugas dari Personal AI Hub');
  url.searchParams.set('dates', `${formatGCalDate(start)}/${formatGCalDate(end)}`);

  window.open(url.toString(), '_blank', 'noopener,noreferrer');
}