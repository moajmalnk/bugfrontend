import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAccessibility } from "@/components/accessibility/AccessibilityProvider";
import {
  getSeasonalPhase,
  istParts,
  msUntilNextIstMidnight,
  seasonNow,
  type SeasonalPhase,
} from "./seasonalWindow";
import { syncSeasonalDocumentIcons } from "./seasonalIcons";

const PREF_KEY = "bugricer-seasonal-effects";
const CELEBRATED_KEY_PREFIX = "bugricer-ny-celebrated-";

/** Routes where an overlay would distract (live calls) or leak into output (share / verify / print). */
const EXCLUDED_ROUTE_PATTERNS = [/\/meet\/[^/]+/, /\/share\//, /\/verify\//, /print/i];

export function isSeasonalExcludedPath(pathname: string): boolean {
  return EXCLUDED_ROUTE_PATTERNS.some((re) => re.test(pathname));
}

interface SeasonalContextValue {
  phase: SeasonalPhase | null;
  /** IST calendar day (YYYY-MM-DD); changes at midnight so day-specific copy refreshes. */
  dayKey: string;
  /** User preference (persisted per browser). */
  enabled: boolean;
  setEnabled: (next: boolean) => void;
  reducedMotion: boolean;
  /** Static decorations (logo hat, greeting strip) may render. */
  decorationsVisible: boolean;
  /** Motion effects (snowfall, twinkle) may run. */
  effectsAllowed: boolean;
  /** Set to the new year when the app was open across 31 Dec → 1 Jan midnight IST. */
  celebrateYear: number | null;
  finishCelebration: () => void;
}

const inert: SeasonalContextValue = {
  phase: null,
  dayKey: "",
  enabled: false,
  setEnabled: () => undefined,
  reducedMotion: true,
  decorationsVisible: false,
  effectsAllowed: false,
  celebrateYear: null,
  finishCelebration: () => undefined,
};

const SeasonalContext = createContext<SeasonalContextValue>(inert);

function istDayKey(ms: number): string {
  const { year, month, day } = istParts(ms);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function readPref(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) !== "off";
  } catch {
    return true;
  }
}

function alreadyCelebrated(year: number): boolean {
  try {
    return localStorage.getItem(`${CELEBRATED_KEY_PREFIX}${year}`) === "1";
  } catch {
    return true;
  }
}

/**
 * Owns the holiday-season state: which phase is active (IST), the user's opt-out,
 * and the one-time New Year moment. Re-evaluates at each IST midnight and when the
 * tab becomes visible again (timers are throttled in background tabs).
 */
export function SeasonalProvider({ children }: { children: ReactNode }) {
  const { settings } = useAccessibility();
  const reducedMotion = settings.reducedMotion;

  const [phase, setPhase] = useState<SeasonalPhase | null>(() => getSeasonalPhase());
  const [dayKey, setDayKey] = useState<string>(() => istDayKey(seasonNow()));
  const [enabled, setEnabledState] = useState<boolean>(readPref);
  const [celebrateYear, setCelebrateYear] = useState<number | null>(null);
  const prevPhaseRef = useRef<SeasonalPhase | null>(phase);

  const evaluate = useCallback(() => {
    const now = seasonNow();
    const next = getSeasonalPhase(now);
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = next;
    setPhase(next);
    setDayKey(istDayKey(now));

    if (prev === "nye" && next === null) {
      const { year, month, day } = istParts(now);
      if (month === 1 && day === 1 && !alreadyCelebrated(year)) {
        setCelebrateYear(year);
      }
    }
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        evaluate();
        schedule();
      }, msUntilNextIstMidnight() + 50);
    };
    schedule();

    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      clearTimeout(timer);
      evaluate();
      schedule();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [evaluate]);

  const setEnabled = useCallback((next: boolean) => {
    setEnabledState(next);
    try {
      localStorage.setItem(PREF_KEY, next ? "on" : "off");
    } catch {
      // Preference stays in memory for this session
    }
  }, []);

  const finishCelebration = useCallback(() => {
    setCelebrateYear((year) => {
      if (year !== null) {
        try {
          localStorage.setItem(`${CELEBRATED_KEY_PREFIX}${year}`, "1");
        } catch {
          // Worst case the burst could replay once on another midnight crossing
        }
      }
      return null;
    });
  }, []);

  const decorationsVisible = phase !== null && enabled;

  useEffect(() => {
    syncSeasonalDocumentIcons(decorationsVisible);
    const onLoad = () => syncSeasonalDocumentIcons(decorationsVisible);
    window.addEventListener("load", onLoad);
    return () => window.removeEventListener("load", onLoad);
  }, [decorationsVisible]);

  const value = useMemo<SeasonalContextValue>(() => {
    return {
      phase,
      dayKey,
      enabled,
      setEnabled,
      reducedMotion,
      decorationsVisible,
      effectsAllowed: decorationsVisible && !reducedMotion,
      celebrateYear,
      finishCelebration,
    };
  }, [phase, dayKey, enabled, setEnabled, reducedMotion, decorationsVisible, celebrateYear, finishCelebration]);

  return <SeasonalContext.Provider value={value}>{children}</SeasonalContext.Provider>;
}

export function useSeasonal(): SeasonalContextValue {
  return useContext(SeasonalContext);
}
