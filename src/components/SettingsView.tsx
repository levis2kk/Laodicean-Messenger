import { ExternalLink, Monitor, Moon, Sun, Trash2 } from 'lucide-react';
import type { ThemePreference } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  theme: ThemePreference;
  onChangeTheme: (theme: ThemePreference) => void;
  cachedArticleCount: number;
  savedCount: number;
  feedSource: string;
  onClearCache: () => void;
}

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  icon: typeof Sun;
}[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export function SettingsView({
  theme,
  onChangeTheme,
  cachedArticleCount,
  savedCount,
  feedSource,
  onClearCache,
}: SettingsViewProps) {
  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-8">
      <div>
        <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[#14171A] sm:text-3xl dark:text-[#F0F3F6]">
          Settings
        </h1>
        <p className="mt-1 text-sm text-[#52606D] dark:text-[#9CA3AF]">
          Manage app installation, reading appearance, and offline cache.
        </p>
      </div>

      {/* Install PWA Section */}
      <section className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]">
        <h2 className="text-base font-semibold text-[#14171A] dark:text-[#F0F3F6]">
          Install Mobile App
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-[#52606D] dark:text-[#9CA3AF]">
          Add JW Newsroom Tracker to your home screen for instant launch,
          offline reading, and reliable background push alerts.
        </p>
        <div className="mt-4">
          <PWAInstallButton variant="card" />
        </div>
      </section>

      {/* Appearance Theme Switcher */}
      <section className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]">
        <h2 className="text-base font-semibold text-[#14171A] dark:text-[#F0F3F6]">
          Appearance
        </h2>
        <p className="mt-1 text-sm text-[#52606D] dark:text-[#9CA3AF]">
          Choose your reading canvas theme.
        </p>
        <div
          className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl bg-[#F3F4F1] p-1 dark:bg-[#1E252E]"
          role="group"
          aria-label="Theme preference"
        >
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            const active = theme === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => onChangeTheme(option.value)}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#14171A] shadow-sm dark:bg-[#2C3643] dark:text-[#F0F3F6]'
                    : 'text-[#52606D] hover:text-[#14171A] dark:text-[#9CA3AF] dark:hover:text-[#F0F3F6]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Offline Reading Storage */}
      <section className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]">
        <h2 className="text-base font-semibold text-[#14171A] dark:text-[#F0F3F6]">
          Offline Reading Cache
        </h2>
        <p className="mt-1 text-sm text-[#52606D] dark:text-[#9CA3AF] tabular-nums">
          {cachedArticleCount} cached feed{' '}
          {cachedArticleCount === 1 ? 'article' : 'articles'}
          <span className="mx-1.5" aria-hidden="true">
            ·
          </span>
          {savedCount} bookmarked for offline access
        </p>
        <button
          type="button"
          onClick={onClearCache}
          className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#DADCD7] px-4 py-2 text-sm font-medium text-[#374151] transition-colors hover:bg-[#F3F4F2] dark:border-[#2B333E] dark:text-[#D1D5DB] dark:hover:bg-[#1E252E]"
        >
          <Trash2 className="h-4 w-4 shrink-0" strokeWidth={1.8} />
          <span>Clear Cached Articles</span>
        </button>
      </section>

      {/* Official Source Info */}
      <section className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]">
        <h2 className="text-base font-semibold text-[#14171A] dark:text-[#F0F3F6]">
          Newsroom Feed Source
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-[#52606D] dark:text-[#9CA3AF]">
          Articles are fetched and parsed directly from the official public RSS
          feed on jw.org.
        </p>
        <p className="mt-3 break-all font-mono text-xs text-[#52606D] dark:text-[#9CA3AF]">
          {feedSource}
        </p>
        <div className="mt-4 flex flex-wrap gap-4">
          <a
            href="https://www.jw.org/en/news/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#2557A7] hover:underline dark:text-[#6DA3F5]"
          >
            <span>Visit jw.org Newsroom</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </section>
    </div>
  );
}
