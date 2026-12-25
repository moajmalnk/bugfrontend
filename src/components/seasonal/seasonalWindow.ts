/**
 * Holiday season window for BugRicer.
 *
 * Why IST: the whole team (and every other date rule in the app, e.g. birthdays
 * and attendance) runs on Asia/Kolkata. Using the device clock would switch the
 * theme on/off at different moments for remote teammates.
 */

export type SeasonalPhase = "christmas" | "nye";

/** Inclusive IST month-day bounds. Christmas mood from the 15th, NYE countdown on the 31st. */
export const SEASON_START = "12-15";
export const SEASON_END = "12-31";

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const OVERRIDE_KEY = "bugricer-season-override";
const CLOCK_OFFSET_KEY = "bugricer-season-clock-offset";

type DevOverride = SeasonalPhase | "off" | null;

/**
 * Why: QA must preview Christmas / NYE / midnight rollover without changing the
 * OS clock. `?season=christmas|nye|off|auto` and `?seasonClock=<ISO>` are read
 * once and kept in sessionStorage so SPA navigation keeps the preview. DEV only.
 */
function readDevParams(): void {
  if (!import.meta.env.DEV || typeof window === "undefined") return;
  try {
    const params = new URLSearchParams(window.location.search);
    const season = params.get("season");
    if (season === "auto") sessionStorage.removeItem(OVERRIDE_KEY);
    else if (season === "christmas" || season === "nye" || season === "off") {
      sessionStorage.setItem(OVERRIDE_KEY, season);
    }
    const clock = params.get("seasonClock");
    if (clock === "auto") sessionStorage.removeItem(CLOCK_OFFSET_KEY);
    else if (clock) {
      const target = Date.parse(clock);
      if (Number.isFinite(target)) {
        sessionStorage.setItem(CLOCK_OFFSET_KEY, String(target - Date.now()));
      }
    }
  } catch {
    // sessionStorage unavailable (private mode quota) — previews just don't persist
  }
}

readDevParams();

function getDevOverride(): DevOverride {
  if (!import.meta.env.DEV) return null;
  try {
    const v = sessionStorage.getItem(OVERRIDE_KEY);
    return v === "christmas" || v === "nye" || v === "off" ? v : null;
  } catch {
    return null;
  }
}

/** Current time in ms, shifted by the DEV-only preview clock. */
export function seasonNow(): number {
  if (!import.meta.env.DEV) return Date.now();
  try {
    const offset = Number(sessionStorage.getItem(CLOCK_OFFSET_KEY) || 0);
    return Date.now() + (Number.isFinite(offset) ? offset : 0);
  } catch {
    return Date.now();
  }
}

/** IST calendar parts for a UTC timestamp (IST has no DST, so a fixed offset is exact). */
export function istParts(ms: number): { year: number; month: number; day: number } {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

function mmdd(month: number, day: number): string {
  return `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function getSeasonalPhase(ms: number = seasonNow()): SeasonalPhase | null {
  const override = getDevOverride();
  if (override === "off") return null;
  if (override) return override;

  const { month, day } = istParts(ms);
  const key = mmdd(month, day);
  if (key < SEASON_START || key > SEASON_END) return null;
  return key === SEASON_END ? "nye" : "christmas";
}

/** Milliseconds until the next 00:00 IST — used to re-evaluate the phase without a reload. */
export function msUntilNextIstMidnight(ms: number = seasonNow()): number {
  const ist = ms + IST_OFFSET_MS;
  const next = (Math.floor(ist / DAY_MS) + 1) * DAY_MS;
  return Math.max(250, next - ist);
}

/** Timestamp (real UTC ms, in preview-clock space) of the coming 1 Jan 00:00 IST. */
export function nextNewYearMs(ms: number = seasonNow()): number {
  const { year } = istParts(ms);
  return Date.UTC(year + 1, 0, 1) - IST_OFFSET_MS;
}

/** Whole IST calendar days left until 1 Jan (31 Dec → 1). */
export function daysUntilNewYear(ms: number = seasonNow()): number {
  const ist = ms + IST_OFFSET_MS;
  const todayStart = Math.floor(ist / DAY_MS) * DAY_MS;
  const nyStart = nextNewYearMs(ms) + IST_OFFSET_MS;
  return Math.max(0, Math.round((nyStart - todayStart) / DAY_MS));
}

/** The year the season is leading into (e.g. 2027 during Dec 2026). */
export function upcomingYear(ms: number = seasonNow()): number {
  return istParts(ms).year + 1;
}
