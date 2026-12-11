export function ShimmerWave({ className = '' }) {
  return (
    <svg
      className={`shimmer-wave ${className}`.trim()}
      viewBox="0 0 120 8"
      width="96"
      height="8"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M1 4.5 C 11 1.5, 21 7.5, 31 4.5 C 41 1.5, 51 7.5, 61 4.5 C 71 1.5, 81 7.5, 91 4.5 C 101 1.5, 111 7.5, 119 4.5"
        stroke="#B8391A"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="wordmark">
      <span className="wordmark-text">Mirage</span>
      <ShimmerWave className="wordmark-wave" />
    </span>
  );
}

export function LoadingLine({ label = 'Loading' }) {
  return (
    <div className="loading-line" role="status" aria-live="polite">
      <ShimmerWave />
      <span className="label-small">{label}</span>
    </div>
  );
}
