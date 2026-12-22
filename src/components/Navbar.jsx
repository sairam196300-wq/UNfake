import BrandMark from './BrandMark';
import ThemeToggle from './ThemeToggle';

const NAV_ITEMS = [
  { id: 'protect', label: 'Protect' },
  { id: 'verify', label: 'Verify' },
  { id: 'vault', label: 'My Vault' },
];

export default function Navbar({
  activeRoute,
  onNavigate,
  isDark,
  onToggleTheme,
  connectionState,
  user,
  keyFingerprintShort,
  onSignOut,
}) {
  const isConnected = connectionState.status === 'connected';
  const isError = connectionState.status === 'error';

  const statusLabel = isConnected
    ? 'CLOUD CONNECTED'
    : isError
      ? 'CLOUD OFFLINE'
      : 'SYNCING…';

  const dotClass = isConnected
    ? 'bg-verified'
    : isError
      ? 'bg-tampered'
      : 'bg-warning';

  return (
    <header className="min-h-[58px] bg-surface-nav border-b border-border-panel px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0 print:hidden">
      {/* Left: Brand emblem + wordmark + live connection badge */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => onNavigate('protect')}
          className="flex items-center gap-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded-sm"
        >
          <BrandMark size={28} />
          <span className="font-headline text-title-md text-on-surface tracking-tight">
            VeriDNA
          </span>
        </button>

        <span
          role="status"
          title={connectionState.detail}
          className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-surface-recessed border border-border-recessed text-on-surface-muted font-mono text-mono-sm tabular-nums"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`}
            aria-hidden="true"
          />
          <span>{statusLabel}</span>
        </span>
      </div>

      {/* Center: Segmented workspace mode switch */}
      <nav aria-label="Workspace mode">
        <div
          role="tablist"
          className="inline-flex items-center p-1 bg-surface-recessed border border-border-recessed rounded gap-1"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onNavigate(item.id)}
                className={`px-3.5 py-1 rounded-sm font-body text-label-md font-medium transition-colors duration-state-change ease-state-change ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Right: Theme switch + identity chip + quick actions */}
      <div className="flex items-center gap-2.5 flex-wrap">
        <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />

        {user ? (
          <>
            <div className="hidden md:block px-2.5 py-1 bg-surface-recessed border border-border-recessed rounded-sm font-mono text-mono-sm text-on-surface tabular-nums">
              fp: {keyFingerprintShort}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('verify')}
              className="px-2.5 py-1 rounded-sm bg-surface-panel border border-border-panel text-on-surface-muted hover:text-on-surface hover:border-primary-text/60 font-body text-label-sm transition-colors duration-state-change ease-state-change"
            >
              Guest Verify
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="px-2 py-1 rounded-sm text-on-surface-muted hover:text-on-surface font-body text-label-sm transition-colors duration-state-change ease-state-change"
            >
              Sign out
            </button>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-surface-recessed border border-border-panel text-on-surface-muted font-mono text-mono-sm">
              Guest Mode
            </span>
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              className="px-3 py-1.5 rounded-sm bg-surface-elevated border border-border-panel text-on-surface hover:border-primary-text/60 font-body text-label-sm font-medium transition-colors duration-state-change ease-state-change"
            >
              Sign in
            </button>
          </>
        )}
      </div>
    </header>
  );
}
