import { getSeasonalPhase } from "./seasonalWindow";

const PREF_KEY = "bugricer-seasonal-effects";

export const SEASONAL_ICON_PATHS = {
  faviconDark: "/seasonal-icons/favicon-dark.png",
  faviconLight: "/seasonal-icons/favicon-light.png",
  faviconIco: "/seasonal-icons/favicon.ico",
  appleTouchIcon: "/seasonal-icons/apple-touch-icon.png",
  manifest: "/seasonal-icons/manifest.json",
  icon192: "/seasonal-icons/icon-192.png",
  icon512: "/seasonal-icons/icon-512.png",
  notificationIcon: "/seasonal-icons/notification-icon.png",
  markBlack: "/seasonal-icons/mark-black.png",
  markWhite: "/seasonal-icons/mark-white.png",
} as const;

const STANDARD_ICON_PATHS = {
  faviconDark: "/favicon-dark.png",
  faviconLight: "/favicon-light.png",
  faviconIco: "/favicon.ico",
  appleTouchIcon: "/apple-touch-icon.png",
  manifest: "/manifest.json",
  icon192: "/icon-192.png",
  notificationIcon: "/notification-icon.png",
} as const;

/**
 * Why: Google/Bing cache site favicons in search results for weeks. Keep search
 * crawlers on the canonical year-round BugRicer mark even during December.
 */
function isSearchCrawler(): boolean {
  if (typeof navigator === "undefined") return false;
  return /googlebot|bingbot|slurp|duckduckbot|baiduspider|yandexbot/i.test(
    navigator.userAgent || ""
  );
}

/** Non-React check for notification services & imperative callers. */
export function isSeasonalIconsActiveNow(): boolean {
  if (isSearchCrawler()) return false;
  if (getSeasonalPhase() === null) return false;
  try {
    return localStorage.getItem(PREF_KEY) !== "off";
  } catch {
    return true;
  }
}

export function getAppNotificationIcon(): string {
  return isSeasonalIconsActiveNow()
    ? SEASONAL_ICON_PATHS.notificationIcon
    : STANDARD_ICON_PATHS.notificationIcon;
}

export function getAppFaviconIco(): string {
  return isSeasonalIconsActiveNow()
    ? SEASONAL_ICON_PATHS.faviconIco
    : STANDARD_ICON_PATHS.faviconIco;
}

function setLinkHref(id: string, href: string): void {
  const el = document.getElementById(id) as HTMLLinkElement | null;
  if (!el) return;
  if (el.getAttribute("href") === href) return;
  el.setAttribute("href", href);
}

/**
 * Sync `<head>` favicons, Apple touch icon, and PWA manifest `<link>` with the
 * active seasonal state. Automatically flips back to canonical icons at 00:00 IST
 * on 1 Jan or whenever the user turns off seasonal effects.
 */
export function syncSeasonalDocumentIcons(active: boolean): void {
  if (typeof document === "undefined" || isSearchCrawler()) return;

  const useSeasonal = active;
  setLinkHref(
    "br-favicon-dark",
    useSeasonal ? SEASONAL_ICON_PATHS.faviconDark : STANDARD_ICON_PATHS.faviconDark
  );
  setLinkHref(
    "br-favicon-light",
    useSeasonal ? SEASONAL_ICON_PATHS.faviconLight : STANDARD_ICON_PATHS.faviconLight
  );
  setLinkHref(
    "br-apple-touch-icon",
    useSeasonal ? SEASONAL_ICON_PATHS.appleTouchIcon : STANDARD_ICON_PATHS.appleTouchIcon
  );
  setLinkHref(
    "br-manifest",
    useSeasonal ? SEASONAL_ICON_PATHS.manifest : STANDARD_ICON_PATHS.manifest
  );
}
