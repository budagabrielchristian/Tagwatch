import { useId } from "react";

/**
 * Semnul Tagwatch: „TW”, T-ul în culoarea textului și W-ul ca o linie de preț, în albastrul site-ului.
 * Aceleași forme ca în favicon (public/favicon.svg), fără pătratul de fundal.
 */
export function Logo() {
  const grad = useId();
  return (
    <span className="inline-flex items-center gap-2 text-ink">
      <svg width="40" height="18" viewBox="193 438 887 400" aria-hidden="true">
        <defs>
          <linearGradient id={grad} x1="513" y1="470" x2="1000" y2="840" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#8fb0ff" />
            <stop offset="0.45" stopColor="#4f7bff" />
            <stop offset="1" stopColor="#2f5bf5" />
          </linearGradient>
        </defs>
        <path d="M193 516 270 438H720L641 516H469V752L382 832V516Z" fill="currentColor" />
        <path d="M513 552H600V638L745 490 847 609 966 438H1080L856 752 743 620 513 838Z" fill={`url(#${grad})`} />
      </svg>
      <span className="text-lg font-medium tracking-[-0.03em] max-[379px]:sr-only">Tagwatch</span>
    </span>
  );
}
