import { useEffect, useMemo, useState } from "react";
import { Gift, PartyPopper, Snowflake, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSeasonal } from "./SeasonalContext";
import {
  daysUntilNewYear,
  istParts,
  nextNewYearMs,
  seasonNow,
  upcomingYear,
  type SeasonalPhase,
} from "./seasonalWindow";

const DISMISS_PREFIX = "bugricer-seasonal-greeting-";
const LIGHT_COLORS = ["#ef4444", "#fbbf24", "#10b981", "#38bdf8"];
const LIGHT_COUNT = 18;

function dismissKey(phase: SeasonalPhase): string {
  return `${DISMISS_PREFIX}${istParts(seasonNow()).year}-${phase}`;
}

function readDismissed(phase: SeasonalPhase): boolean {
  try {
    return localStorage.getItem(dismissKey(phase)) === "1";
  } catch {
    return false;
  }
}

function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

/** Copy follows the IST calendar so the message is always true for the day it's read. */
function useGreetingCopy(phase: SeasonalPhase, firstName: string, dayKey: string) {
  return useMemo(() => {
    const now = seasonNow();
    const { year, month, day } = istParts(now);
    const next = upcomingYear(now);
    const name = firstName ? `, ${firstName}` : "";

    if (phase === "nye") {
      return {
        icon: PartyPopper,
        title: `Last day of ${year}${name}`,
        body: `Thank you for every bug found and every fix shipped. See you in ${next}.`,
      };
    }
    if (month === 12 && day < 24) {
      const left = 25 - day;
      return {
        icon: Gift,
        title: `Christmas is ${left} day${left === 1 ? "" : "s"} away${name}`,
        body: "Wrapping up the year? Here's to clean builds and calm releases.",
      };
    }
    if (month === 12 && day === 24) {
      return {
        icon: Sparkles,
        title: `Happy Christmas Eve${name}`,
        body: "Wishing you a peaceful evening. The bugs can wait until tomorrow.",
      };
    }
    if (month === 12 && day === 25) {
      return {
        icon: Gift,
        title: `Merry Christmas${name}`,
        body: "Wishing you a calm, bug-free holiday season from the BugRicer team.",
      };
    }
    return {
      icon: Snowflake,
      title: `Season's greetings${name}`,
      body: `Closing out ${year}. Thank you for helping every release ship better.`,
    };
    // dayKey re-runs the copy at IST midnight even when the phase itself is unchanged
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, firstName, dayKey]);
}

function NewYearCountdown({ year }: { year: number }) {
  const [left, setLeft] = useState(() => nextNewYearMs() - seasonNow());

  useEffect(() => {
    const id = window.setInterval(() => setLeft(nextNewYearMs() - seasonNow()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span
      role="timer"
      aria-label={`Time until ${year}`}
      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/60 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
    >
      <span className="font-mono tabular-nums">{formatCountdown(left)}</span>
      <span className="font-medium opacity-80">to {year}</span>
    </span>
  );
}

/**
 * Slim, dismissible holiday greeting at the top of the app content.
 * Dismissal is remembered per phase so the NYE countdown still appears once on 31 Dec.
 */
export function SeasonalGreetingStrip({ firstName }: { firstName: string }) {
  const { phase, dayKey, decorationsVisible, effectsAllowed } = useSeasonal();
  const [dismissed, setDismissed] = useState(() => (phase ? readDismissed(phase) : false));

  useEffect(() => {
    setDismissed(phase ? readDismissed(phase) : false);
  }, [phase]);

  if (!phase || !decorationsVisible) return null;
  return (
    <GreetingBody
      phase={phase}
      dayKey={dayKey}
      firstName={firstName}
      dismissed={dismissed}
      animate={effectsAllowed}
      onDismissChange={(next) => {
        setDismissed(next);
        try {
          if (next) localStorage.setItem(dismissKey(phase), "1");
          else localStorage.removeItem(dismissKey(phase));
        } catch {
          // Dismissal just won't persist across reloads
        }
      }}
    />
  );
}

function GreetingBody({
  phase,
  dayKey,
  firstName,
  dismissed,
  animate,
  onDismissChange,
}: {
  phase: SeasonalPhase;
  dayKey: string;
  firstName: string;
  dismissed: boolean;
  animate: boolean;
  onDismissChange: (next: boolean) => void;
}) {
  const copy = useGreetingCopy(phase, firstName, dayKey);
  const nextYear = upcomingYear();
  const days = daysUntilNewYear();
  const Icon = copy.icon;

  if (dismissed) {
    return (
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => onDismissChange(false)}
          className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-border/60 bg-background/80 px-3 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground hover:bg-accent/60"
          aria-label="Show holiday greeting"
        >
          <Snowflake className="h-3.5 w-3.5 text-sky-500" aria-hidden />
          {phase === "nye" ? `Countdown to ${nextYear}` : "Season's greetings"}
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="Holiday greeting"
      className="relative overflow-hidden rounded-2xl border border-border/60 bg-background/80 backdrop-blur-sm"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-red-500/[0.06] via-transparent to-emerald-500/[0.06] dark:from-red-500/10 dark:to-emerald-500/10"
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-4 top-0 h-3">
        <div className="absolute inset-x-0 top-[3px] h-px bg-border" />
        <div className="relative flex justify-between">
          {Array.from({ length: LIGHT_COUNT }, (_, i) => (
            <span
              key={i}
              className={cn("mt-[2px] h-1.5 w-1.5 rounded-full", animate && "seasonal-twinkle")}
              style={{
                backgroundColor: LIGHT_COLORS[i % LIGHT_COLORS.length],
                boxShadow: `0 0 6px ${LIGHT_COLORS[i % LIGHT_COLORS.length]}`,
                animationDelay: animate ? `${(i % 6) * 0.35}s` : undefined,
              }}
            />
          ))}
        </div>
      </div>

      <div className="relative flex min-h-[4.25rem] items-center gap-3 px-4 pb-3 pt-4 sm:px-5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-red-500 to-rose-700 shadow-md shadow-red-500/20">
          <Icon className="h-5 w-5 text-white" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground sm:text-base">{copy.title}</p>
          <p className="truncate text-xs text-muted-foreground sm:text-sm">{copy.body}</p>
        </div>
        <div className="hidden shrink-0 sm:block">
          {phase === "nye" ? (
            <NewYearCountdown year={nextYear} />
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300/60 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
              <span className="tabular-nums">{days}</span> day{days === 1 ? "" : "s"} to {nextYear}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => onDismissChange(true)}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
          aria-label="Dismiss holiday greeting"
          title="Dismiss"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
