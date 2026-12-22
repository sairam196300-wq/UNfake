export default function ThemeToggle({ isDark, onToggle }) {
  return (
    <div className="inline-flex items-center gap-1.5 px-2 py-1 bg-surface-recessed border border-border-recessed rounded-sm">
      <span
        className={`material-symbols-outlined text-[14px] ${
          isDark ? 'text-on-surface-muted' : 'text-primary-text'
        }`}
        aria-hidden="true"
      >
        light_mode
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={isDark}
        aria-label="Dark mode"
        onClick={onToggle}
        className={`relative inline-flex shrink-0 items-center w-[38px] h-[20px] rounded-full p-[2px] border transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
          isDark
            ? 'bg-primary border-primary'
            : 'bg-surface-elevated border-border-panel'
        }`}
      >
        <span
          className={`w-[14px] h-[14px] rounded-full transition-transform duration-state-change ease-state-change ${
            isDark
              ? 'bg-on-primary translate-x-[18px]'
              : 'bg-on-surface translate-x-0'
          }`}
        />
      </button>
      <span
        className={`material-symbols-outlined text-[14px] ${
          isDark ? 'text-primary-text' : 'text-on-surface-muted'
        }`}
        aria-hidden="true"
      >
        dark_mode
      </span>
    </div>
  );
}
