export const VAPID_PUBLIC_KEY =
  'BAldp5Jo2p2t9GfuMtKrw_XcQo8Iic3Pq6r0p_yyuVLt5aEgWKgWCJWRC_hIzWymkVwcqHDk1NUY-L-s9DAO_ww';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getPwaNotificationStatus(): {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
} {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { supported: false, permission: 'unsupported' };
  }
  return { supported: true, permission: Notification.permission };
}

export async function sendLocalPwaNotification(
  title: string,
  body: string,
  listingId?: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, {
          body,
          icon: './icons/icon-192.png',
          badge: './icons/favicon.png',
          tag: listingId ? `puglia-radar-${listingId}` : `puglia-radar-${Date.now()}`,
          data: { listingId: listingId || '', url: './' },
        });
        return true;
      }
    }
    new Notification(title, { body, icon: './icons/icon-192.png' });
    return true;
  } catch {
    return false;
  }
}

export async function enableAndSubscribePwaPush(): Promise<{
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  subscriptionJson?: string;
  error?: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      permission: 'unsupported',
      error:
        'Su iPhone aggiungi prima Puglia Radar alla schermata Home da Safari (Condividi → Aggiungi a Home) per sbloccare le notifiche Push.',
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return {
        ok: false,
        permission,
        error: 'Permesso notifiche negato nelle impostazioni del browser/telefono.',
      };
    }

    let subscriptionJson: string | undefined;
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        const keyBytes = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes.buffer as ArrayBuffer,
        });
      }
      subscriptionJson = JSON.stringify(sub);
      localStorage.setItem('phr_webpush_sub_v1', subscriptionJson);
    }

    await sendLocalPwaNotification(
      '🔔 Puglia Radar · Notifiche Attive!',
      'Riceverai qui avvisi sui ribassi di prezzo, nuovi affari orari e reminder in scadenza.'
    );

    return { ok: true, permission, subscriptionJson };
  } catch (err) {
    return {
      ok: false,
      permission: Notification.permission,
      error: err instanceof Error ? err.message : 'Errore attivazione Web Push',
    };
  }
}
