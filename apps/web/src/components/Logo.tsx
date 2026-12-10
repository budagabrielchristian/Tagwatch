/** Semnul Tagwatch: o etichetă de preț, desenată cu linie, în culoarea textului. */
export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 text-ink">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="text-link">
        <path
          d="M4 4h7.4l8.1 8.1a1.6 1.6 0 0 1 0 2.3l-5.1 5.1a1.6 1.6 0 0 1-2.3 0L4 11.4z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx="8.3" cy="8.3" r="1.5" fill="currentColor" />
      </svg>
      <span className="text-lg font-medium tracking-[-0.03em] max-[379px]:sr-only">Tagwatch</span>
    </span>
  );
}
