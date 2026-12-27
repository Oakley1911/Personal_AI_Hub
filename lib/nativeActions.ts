import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

/**
 * Mengirim / menjadwalkan pengingat tugas.
 * - Jika `dueDateIso` diisi dan waktunya di masa depan, notifikasi dijadwalkan tepat di waktu itu.
 * - Jika kosong atau sudah lewat, notifikasi dijadwalkan `delaySeconds` detik dari sekarang.
 */
export async function scheduleTaskReminder(
  title: string,
  notes: string,
  dueDateIso?: string | null,
  delaySeconds = 5
) {
  const body = notes.trim() || 'Waktunya mengerjakan tugas ini!';

  let scheduleAt = new Date(Date.now() + delaySeconds * 1000);
  let infoText = `Pengingat dijadwalkan dalam ${delaySeconds} detik.`;

  if (dueDateIso) {
    const target = new Date(dueDateIso);
    if (!Number.isNaN(target.getTime()) && target.getTime() > Date.now() + 2000) {
      scheduleAt = target;
      const formatted = target.toLocaleString('id-ID', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
      infoText = `Pengingat dijadwalkan untuk ${formatted}.`;
    }
  }

  if (Capacitor.isNativePlatform()) {
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') {
      throw new Error('Izin notifikasi ditolak di pengaturan HP.');
    }

    const id = Math.floor(Date.now() % 2147483647);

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
    return infoText;
  }

  // Fallback jika dibuka lewat browser laptop/web
  if (typeof window !== 'undefined' && 'Notification' in window) {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      const waitMs = Math.max(1000, scheduleAt.getTime() - Date.now());
      // Batasi setTimeout agar tidak overflow 32-bit integer di browser (maks ~24 hari)
      if (waitMs <= 2147483647) {
        setTimeout(() => {
          new Notification(`Pengingat Tugas: ${title}`, { body });
        }, waitMs);
      }
      return infoText;
    }
  }

  throw new Error('Izinkan notifikasi di browser/HP untuk memakai fitur pengingat.');
}

/**
 * Membuka Google Calendar dengan detail tugas yang sudah terisi otomatis.
 * Jika `dueDateIso` diisi, jadwal di kalender akan menyesuaikan tanggal tersebut.
 */
export function openInGoogleCalendar(
  title: string,
  notes: string,
  dueDateIso?: string | null
) {
  let start = new Date(Date.now() + 60 * 60 * 1000); // default: 1 jam dari sekarang
  if (dueDateIso) {
    const parsed = new Date(dueDateIso);
    if (!Number.isNaN(parsed.getTime())) start = parsed;
  }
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