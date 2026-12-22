export default function BrandMark({ size = 28 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M12 7H4L6.5 10.5H11"
        stroke="rgb(var(--color-on-surface))"
        strokeWidth="1.4"
        strokeLinecap="square"
      />
      <path
        d="M11 12.5H5.5L8 16H11.5"
        stroke="rgb(var(--color-on-surface))"
        strokeWidth="1.4"
        strokeLinecap="square"
      />
      <path
        d="M11.5 18H8L10.5 21H12.5"
        stroke="rgb(var(--color-on-surface-muted))"
        strokeWidth="1.2"
        strokeLinecap="square"
      />
      <path
        d="M16 7H24L21.5 10.5H17"
        stroke="rgb(var(--color-on-surface))"
        strokeWidth="1.4"
        strokeLinecap="square"
      />
      <path
        d="M17 12.5H22.5L20 16H16.5"
        stroke="rgb(var(--color-on-surface))"
        strokeWidth="1.4"
        strokeLinecap="square"
      />
      <path
        d="M16.5 18H20L17.5 21H15.5"
        stroke="rgb(var(--color-on-surface-muted))"
        strokeWidth="1.2"
        strokeLinecap="square"
      />
      <path
        d="M14 2.5V25.5"
        stroke="rgb(var(--color-primary-text))"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
      <path
        d="M14 6.5L16.8 10L14 13.5L11.2 10L14 6.5Z"
        stroke="rgb(var(--color-primary-text))"
        strokeWidth="1.35"
        fill="rgb(var(--color-surface-nav))"
      />
      <path
        d="M14 13.5L16.8 17L14 20.5L11.2 17L14 13.5Z"
        stroke="rgb(var(--color-primary-text))"
        strokeWidth="1.35"
        fill="rgb(var(--color-surface-nav))"
      />
      <path
        d="M10.5 6.5H17.5"
        stroke="rgb(var(--color-primary-text))"
        strokeWidth="1.4"
        strokeLinecap="square"
      />
    </svg>
  );
}
