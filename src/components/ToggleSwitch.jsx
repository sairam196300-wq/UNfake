export default function ToggleSwitch({
  checked,
  onChange,
  label,
  id,
  ariaLabel,
  compact = false,
}) {
  const button = (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel || label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex shrink-0 items-center w-[38px] h-[20px] rounded-full p-[2px] border transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
        checked
          ? 'bg-primary border-primary'
          : 'bg-surface-recessed border-border-panel'
      }`}
    >
      <span
        className={`w-[14px] h-[14px] rounded-full transition-transform duration-state-change ease-state-change ${
          checked
            ? 'bg-on-primary translate-x-[18px]'
            : 'bg-on-surface-muted translate-x-0'
        }`}
      />
    </button>
  );

  if (!label) return button;

  return (
    <label
      htmlFor={id}
      className={`inline-flex items-center justify-between gap-2.5 cursor-pointer select-none ${
        compact
          ? ''
          : 'px-3 py-1.5 bg-surface-panel border border-border-panel rounded-sm'
      }`}
    >
      <span className="text-body-sm text-on-surface">{label}</span>
      {button}
    </label>
  );
}
