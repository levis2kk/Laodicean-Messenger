import {
  Bell,
  BellOff,
  BellRing,
  Check,
  ExternalLink,
  RefreshCw,
  Send,
} from 'lucide-react';
import {
  ALL_NEWS_CATEGORIES,
  type AlertLogEntry,
  type NewsCategory,
  type PollIntervalMinutes,
} from '../types';
import { formatRelativeTime, safeJwHref } from '../utils/format';
import type { NotificationStatus } from '../hooks/usePushNotifications';

interface AlertsViewProps {
  permission: NotificationStatus;
  isSubscribed: boolean;
  inAppAlertsEnabled: boolean;
  categories: NewsCategory[];
  pollIntervalMinutes: PollIntervalMinutes;
  lastCheckedAt: string | null;
  subscriberCount: number;
  alertHistory: AlertLogEntry[];
  busy: boolean;
  checking: boolean;
  feedback: { kind: 'success' | 'info' | 'error'; message: string } | null;
  onEnablePush: () => void;
  onDisablePush: () => void;
  onSendTest: () => void;
  onToggleCategory: (category: NewsCategory) => void;
  onChangeInterval: (minutes: PollIntervalMinutes) => void;
  onToggleInAppAlerts: (enabled: boolean) => void;
  onCheckNow: () => void;
  onSelectArticleById: (articleId: string) => void;
}

const INTERVAL_OPTIONS: { value: PollIntervalMinutes; label: string }[] = [
  { value: 5, label: 'Every 5m' },
  { value: 15, label: 'Every 15m' },
  { value: 30, label: 'Every 30m' },
  { value: 60, label: 'Hourly' },
];

export function AlertsView({
  permission,
  isSubscribed,
  inAppAlertsEnabled,
  categories,
  pollIntervalMinutes,
  lastCheckedAt,
  subscriberCount,
  alertHistory,
  busy,
  checking,
  feedback,
  onEnablePush,
  onDisablePush,
  onSendTest,
  onToggleCategory,
  onChangeInterval,
  onToggleInAppAlerts,
  onCheckNow,
  onSelectArticleById,
}: AlertsViewProps) {
  const pushActive = permission === 'granted' && isSubscribed;

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-8">
      {/* Page heading */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[#14171A] sm:text-3xl dark:text-[#F0F3F6]">
            Push Alerts
          </h1>
          <p className="mt-1 text-sm text-[#52606D] dark:text-[#9CA3AF]">
            Get notified the moment a new release appears on the jw.org newsroom.
          </p>
        </div>
        <button
          type="button"
          onClick={onCheckNow}
          disabled={checking}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#DADCD7] bg-white px-4 py-2 text-sm font-medium text-[#14171A] transition-colors hover:bg-[#F3F4F2] disabled:opacity-60 dark:border-[#2B333E] dark:bg-[#161B22] dark:text-[#F0F3F6] dark:hover:bg-[#1E252E] whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <RefreshCw
            className={`h-4 w-4 shrink-0 ${checking ? 'animate-spin' : ''}`}
            strokeWidth={1.9}
          />
          <span>{checking ? 'Checking feed…' : 'Check Now'}</span>
        </button>
      </div>

      {/* Primary Push Notification Control Card */}
      <section className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                pushActive
                  ? 'bg-[#0F766E] text-white'
                  : 'bg-[#FEF2F4] text-[#BE123C] dark:bg-[#281519] dark:text-[#FB7185]'
              }`}
            >
              {pushActive ? (
                <BellRing className="h-5 w-5" strokeWidth={1.9} />
              ) : permission === 'denied' ? (
                <BellOff className="h-5 w-5" strokeWidth={1.9} />
              ) : (
                <Bell className="h-5 w-5" strokeWidth={1.9} />
              )}
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                {pushActive
                  ? 'Push notifications are active'
                  : permission === 'denied'
                    ? 'Notifications are blocked in browser'
                    : permission === 'unsupported'
                      ? 'Browser push unavailable here'
                      : 'Enable push notifications'}
              </h2>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-[#52606D] dark:text-[#9CA3AF]">
                {pushActive
                  ? 'This device is subscribed to real Web Push alerts from the newsroom poller.'
                  : permission === 'denied'
                    ? 'Open your browser or device settings, allow Notifications for this site, then return here to finish enabling alerts.'
                    : permission === 'unsupported'
                      ? 'Open this app in a standalone browser or install it on your phone to subscribe to background push notifications.'
                      : 'Allow notifications so you receive instant alerts whenever a new news release is published.'}
              </p>
              <p className="mt-2 text-xs text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                Last checked {formatRelativeTime(lastCheckedAt)}
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                Checking every {pollIntervalMinutes}m
                {subscriberCount > 0 && (
                  <>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    {subscriberCount} active{' '}
                    {subscriberCount === 1 ? 'device' : 'devices'}
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center shrink-0">
            {pushActive ? (
              <>
                <button
                  type="button"
                  onClick={onSendTest}
                  disabled={busy}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#BE123C] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#9F1239] disabled:opacity-60 whitespace-nowrap"
                >
                  <Send className="h-4 w-4" strokeWidth={1.8} />
                  <span>Send Test Alert</span>
                </button>
                <button
                  type="button"
                  onClick={onDisablePush}
                  disabled={busy}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#DADCD7] px-4 py-2 text-sm font-medium text-[#374151] transition-colors hover:bg-[#F3F4F2] disabled:opacity-60 dark:border-[#2B333E] dark:text-[#D1D5DB] dark:hover:bg-[#1E252E] whitespace-nowrap"
                >
                  Turn Off
                </button>
              </>
            ) : (
              <>
                {permission !== 'denied' && permission !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={onEnablePush}
                    disabled={busy}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#BE123C] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#9F1239] disabled:opacity-60 whitespace-nowrap"
                  >
                    <Bell className="h-4 w-4" strokeWidth={1.9} />
                    <span>{busy ? 'Enabling…' : 'Enable Notifications'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSendTest}
                  disabled={busy}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#DADCD7] px-4 py-2 text-sm font-medium text-[#374151] transition-colors hover:bg-[#F3F4F2] disabled:opacity-60 dark:border-[#2B333E] dark:text-[#D1D5DB] dark:hover:bg-[#1E252E] whitespace-nowrap"
                >
                  <Send className="h-4 w-4" strokeWidth={1.8} />
                  <span>Preview Alert</span>
                </button>
              </>
            )}
          </div>
        </div>

        {feedback && (
          <div
            className={`mt-4 rounded-xl px-4 py-3 text-sm ${
              feedback.kind === 'error'
                ? 'bg-[#FDF2F2] text-[#9B1C1C] dark:bg-[#2C1618] dark:text-[#F8A5A5]'
                : feedback.kind === 'success'
                  ? 'bg-[#EFF5FA] text-[#1E4469] dark:bg-[#172636] dark:text-[#9AC0E5]'
                  : 'bg-[#F5F5F2] text-[#374151] dark:bg-[#1F2630] dark:text-[#D1D5DB]'
            }`}
          >
            {feedback.message}
          </div>
        )}
      </section>

      {/* Monitoring Schedule & In-App Alerts */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]">
          <h2 className="text-base font-semibold text-[#14171A] dark:text-[#F0F3F6]">
            Check Frequency
          </h2>
          <p className="mt-1 text-sm text-[#52606D] dark:text-[#9CA3AF]">
            How often the tracker checks the live jw.org RSS feed.
          </p>
          <div
            className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-[#F3F4F1] p-1 sm:grid-cols-4 dark:bg-[#1E252E]"
            role="group"
            aria-label="Feed check frequency"
          >
            {INTERVAL_OPTIONS.map((opt) => {
              const active = pollIntervalMinutes === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeInterval(opt.value)}
                  className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#14171A] shadow-sm dark:bg-[#2C3643] dark:text-[#F0F3F6]'
                      : 'text-[#52606D] hover:text-[#14171A] dark:text-[#9CA3AF] dark:hover:text-[#F0F3F6]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex items-center justify-between gap-4 border-t border-[#ECECE7] pt-4 dark:border-[#252D37]">
            <div>
              <p className="text-sm font-medium text-[#14171A] dark:text-[#F0F3F6]">
                In-app banner alerts
              </p>
              <p className="text-xs text-[#52606D] dark:text-[#9CA3AF]">
                Show a toast when new releases arrive while reading.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={inAppAlertsEnabled}
              onClick={() => onToggleInAppAlerts(!inAppAlertsEnabled)}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#BE123C] ${
                inAppAlertsEnabled
                  ? 'bg-[#0F766E]'
                  : 'bg-[#CBD0D6] dark:bg-[#3A434F]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                  inAppAlertsEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Topic Filter Preferences */}
        <section className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]">
          <h2 className="text-base font-semibold text-[#14171A] dark:text-[#F0F3F6]">
            Alert Topics
          </h2>
          <p className="mt-1 text-sm text-[#52606D] dark:text-[#9CA3AF]">
            Choose which newsroom categories trigger notifications.
          </p>
          <div className="mt-3 divide-y divide-[#ECECE7] dark:divide-[#252D37]">
            {ALL_NEWS_CATEGORIES.map((category) => {
              const selected = categories.includes(category);
              const isOnlyOne = selected && categories.length === 1;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => onToggleCategory(category)}
                  disabled={isOnlyOne}
                  className="flex min-h-[44px] w-full items-center justify-between gap-3 py-2 text-left text-sm transition-colors hover:text-[#BE123C] disabled:opacity-60 dark:hover:text-[#FB7185]"
                >
                  <span className="font-medium text-[#14171A] dark:text-[#F0F3F6]">
                    {category}
                  </span>
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
                      selected
                        ? 'border-[#BE123C] bg-[#BE123C] text-white'
                        : 'border-[#C9CDD2] dark:border-[#3A434F]'
                    }`}
                  >
                    {selected && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Recent Alert Log */}
      <section className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-base font-semibold text-[#14171A] dark:text-[#F0F3F6]">
            Recent Alert History
          </h2>
          <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
            {alertHistory.length} recorded
          </span>
        </div>

        {alertHistory.length === 0 ? (
          <p className="mt-4 text-sm text-[#52606D] dark:text-[#9CA3AF]">
            No alerts recorded yet. When new articles are detected on the RSS
            feed or when you send a test alert, they will appear here.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-[#ECECE7] dark:divide-[#252D37]">
            {alertHistory.map((entry) => (
              <li
                key={entry.id}
                className="flex items-start justify-between gap-4 py-3.5"
              >
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onSelectArticleById(entry.articleId)}
                    className="text-left text-sm font-medium leading-snug text-[#14171A] transition-colors hover:text-[#2557A7] dark:text-[#F0F3F6] dark:hover:text-[#6DA3F5]"
                  >
                    {entry.title}
                  </button>
                  <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                    <span>
                      {entry.source === 'test'
                        ? 'Test notification'
                        : entry.source === 'manual-check'
                          ? 'Manual check'
                          : 'Scheduled check'}
                    </span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>{entry.region}</span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>{formatRelativeTime(entry.detectedAt)}</span>
                  </p>
                </div>
                <a
                  href={safeJwHref(entry.link)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open article on jw.org"
                  className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-[#52606D] transition-colors hover:bg-[#F3F4F2] dark:text-[#9CA3AF] dark:hover:bg-[#1F2730]"
                >
                  <ExternalLink className="h-4 w-4" strokeWidth={1.8} />
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
