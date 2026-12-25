import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Santa hat that sits on the bug's head in the BugRicer wordmark.
 * Position is in % of the wordmark image box, so it scales with any logo height.
 */
export function LogoSantaHat({ animate }: { animate: boolean }) {
  const gid = useId().replace(/:/g, "");

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 64 64"
      className={cn(
        "pointer-events-none absolute left-[4.2%] top-[-15%] w-[19%] h-auto overflow-visible drop-shadow-[0_1px_1px_rgba(0,0,0,0.18)]",
        animate && "seasonal-hat-sway"
      )}
      style={{ transform: "rotate(-12deg)", transformOrigin: "50% 85%" }}
    >
      <defs>
        <linearGradient id={`hat-red-${gid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ef4444" />
          <stop offset="1" stopColor="#991b1b" />
        </linearGradient>
        <radialGradient id={`hat-fur-${gid}`} cx="0.4" cy="0.35" r="0.8">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e2e8f0" />
        </radialGradient>
      </defs>
      <path
        d="M9 47 C12 30 22 14 38 9 C46 7 53 9 57 15 C55 19 53 25 53 31 C53 37 55 42 57 47 Z"
        fill={`url(#hat-red-${gid})`}
      />
      <path d="M38 9 C46 7 53 9 57 15 C55 19 53 25 53 31 C48 22 43 14 38 9 Z" fill="#7f1d1d" opacity="0.3" />
      <rect x="4" y="44" width="56" height="13" rx="6.5" fill={`url(#hat-fur-${gid})`} />
      <circle cx="57" cy="15" r="6.5" fill={`url(#hat-fur-${gid})`} />
    </svg>
  );
}
