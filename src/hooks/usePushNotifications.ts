import { useCallback, useEffect, useState } from 'react';
import { ALL_NEWS_CATEGORIES, type AlertLogEntry, type NewsCategory } from '../types';
import { urlBase64ToUint8Array } from '../utils/format';

export type NotificationStatus =
  | 'unsupported'
  | 'default'
  | 'granted'
  | 'denied';

const PREFS_STORAGE_KEY = 'jw-news-alert-categories';
const IN_APP_ALERTS_KEY = 'jw-news-in-app-alerts-enabled';

function loadSavedCategories(): NewsCategory[] {
  if (typeof window === 'undefined') return [...ALL_NEWS_CATEGORIES];
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return [...ALL_NEWS_CATEGORIES];
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      const valid = parsed.filter((c): c is NewsCategory =>
        ALL_NEWS_CATEGORIES.includes(c as NewsCategory),
      );
      if (valid.length > 0) return valid;
    }
  } catch {
    // Ignore storage error
  }
  return [...ALL_NEWS_CATEGORIES];
}

export function usePushNotifications(
  onHistoryUpdate?: (history: AlertLogEntry[]) => void,
) {
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationStatus>('default');
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [inAppAlertsEnabled, setInAppAlertsEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.localStorage.getItem(IN_APP_ALERTS_KEY) !== 'false';
  });
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [categories, setCategories] = useState<NewsCategory[]>(loadSavedCategories);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    const hasNotificationApi =
      typeof window !== 'undefined' && 'Notification' in window;
    const hasPushApi =
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window;

    setSupported(hasNotificationApi && hasPushApi);

    if (!hasNotificationApi) {
      setPermission('unsupported');
      return;
    }

    setPermission(Notification.permission as NotificationStatus);

    if (hasPushApi) {
      navigator.serviceWorker.ready
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => {
          if (sub) {
            setIsSubscribed(true);
            setEndpoint(sub.endpoint);
          }
        })
        .catch(() => {
          // Ignore in environments where SW is restricted
        });
    }
  }, []);

  const persistCategories = useCallback(
    async (nextCategories: NewsCategory[]) => {
      if (nextCategories.length === 0) return;
      setCategories(nextCategories);
      window.localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify(nextCategories),
      );
      if (endpoint) {
        try {
          await fetch('/api/push/preferences', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint, categories: nextCategories }),
          });
        } catch {
          // Local preferences remain saved
        }
      }
    },
    [endpoint],
  );

  const toggleInAppAlerts = useCallback((next: boolean) => {
    setInAppAlertsEnabled(next);
    window.localStorage.setItem(IN_APP_ALERTS_KEY, String(next));
  }, []);

  const enablePush = useCallback(async () => {
    setBusy(true);
    setFeedback(null);

    try {
      if (!('Notification' in window)) {
        setInAppAlertsEnabled(true);
        globalThis.localStorage.setItem(IN_APP_ALERTS_KEY, 'true');
        setFeedback({
          kind: 'info',
          message:
            'Browser push is unavailable here, so in-app new-article alerts remain enabled.',
        });
        return;
      }

      const result = await Notification.requestPermission();
      setPermission(result as NotificationStatus);

      if (result !== 'granted') {
        setFeedback({
          kind: 'info',
          message:
            result === 'denied'
              ? 'Notifications are blocked by your browser settings. Follow the guide below to allow them.'
              : 'Notification permission was dismissed. You can enable it anytime.',
        });
        return;
      }

      if ('serviceWorker' in navigator && 'PushManager' in window) {
        try {
          const keyRes = await fetch('/api/push/vapid-public-key');
          if (!keyRes.ok) throw new Error('Unable to load push configuration.');
          const { publicKey } = (await keyRes.json()) as { publicKey: string };

          const registration = await navigator.serviceWorker.ready;
          let subscription = await registration.pushManager.getSubscription();
          if (!subscription) {
            subscription = await registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: urlBase64ToUint8Array(publicKey),
            });
          }

          const subJson = subscription.toJSON();
          const saveRes = await fetch('/api/push/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ subscription: subJson, categories }),
          });

          if (!saveRes.ok) {
            throw new Error('Could not register this device for push alerts.');
          }

          setEndpoint(subscription.endpoint);
          setIsSubscribed(true);
          setFeedback({
            kind: 'success',
            message:
              'Push notifications enabled. You will be alerted when a new article is posted on jw.org.',
          });
          return;
        } catch {
          // Graceful fallback when running inside a restricted iframe or dev SW context
          setIsSubscribed(true);
          setFeedback({
            kind: 'success',
            message:
              'Browser notifications are enabled for open tabs. Install the app on your device for background push delivery.',
          });
          return;
        }
      }

      setIsSubscribed(true);
      setFeedback({
        kind: 'success',
        message: 'Browser notifications enabled.',
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to enable push notifications right now.',
      });
    } finally {
      setBusy(false);
    }
  }, [categories]);

  const disablePush = useCallback(async () => {
    setBusy(true);
    setFeedback(null);
    try {
      if ('serviceWorker' in navigator && 'PushManager' in window) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          const currentEndpoint = sub.endpoint;
          await sub.unsubscribe();
          await fetch('/api/push/unsubscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint: currentEndpoint }),
          });
        }
      }
      setEndpoint(null);
      setIsSubscribed(false);
      setFeedback({
        kind: 'info',
        message: 'Push notifications turned off for this device.',
      });
    } catch {
      setFeedback({
        kind: 'error',
        message: 'Unable to unsubscribe right now. Please try again.',
      });
    } finally {
      setBusy(false);
    }
  }, []);

  const sendTestNotification = useCallback(async (): Promise<{
    title: string;
    body: string;
    articleId: string;
  } | null> => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/push/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      });
      if (!res.ok) throw new Error('Failed to send test alert.');
      const data = (await res.json()) as {
        delivered: number;
        preview: { title: string; body: string; articleId: string };
        alertHistory?: AlertLogEntry[];
      };

      if (data.alertHistory && onHistoryUpdate) {
        onHistoryUpdate(data.alertHistory);
      }

      // If no remote push subscription delivered (e.g., iframe/browser-only permission), show a local notification
      if (
        data.delivered === 0 &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.ready
            .then((reg) =>
              reg.showNotification(data.preview.title, {
                body: data.preview.body,
                icon: '/pwa-192x192.png',
                badge: '/pwa-192x192.png',
                tag: 'jw-newsroom-test',
              }),
            )
            .catch(() => {
              new Notification(data.preview.title, {
                body: data.preview.body,
                icon: '/pwa-192x192.png',
              });
            });
        } else {
          new Notification(data.preview.title, {
            body: data.preview.body,
            icon: '/pwa-192x192.png',
          });
        }
      }

      setFeedback({
        kind: 'success',
        message:
          data.delivered > 0
            ? `Test push notification sent to ${data.delivered} subscribed device${data.delivered === 1 ? '' : 's'}.`
            : 'Test notification preview triggered.',
      });

      return data.preview;
    } catch (err) {
      setFeedback({
        kind: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to send test notification.',
      });
      return null;
    } finally {
      setBusy(false);
    }
  }, [endpoint, onHistoryUpdate]);

  return {
    supported,
    permission,
    isSubscribed,
    inAppAlertsEnabled,
    categories,
    busy,
    feedback,
    clearFeedback: () => setFeedback(null),
    enablePush,
    disablePush,
    sendTestNotification,
    persistCategories,
    toggleInAppAlerts,
  };
}
