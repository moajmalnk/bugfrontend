import { useHtmlDark } from "@/hooks/useHtmlDark";
import { cn } from "@/lib/utils";
import { useSeasonal } from "@/components/seasonal/SeasonalContext";
import { SEASONAL_ICON_PATHS } from "@/components/seasonal/seasonalIcons";
import { LogoSantaHat } from "@/components/seasonal/LogoSantaHat";

type BrandLogoProps = {
  className?: string;
  /** Square bug mark. The default is the full BugRicer wordmark. */
  mark?: boolean;
  /** Allow the holiday hat on the logo/mark while the season is active. */
  seasonal?: boolean;
};

/**
 * Why: Light and dark surfaces need opposite inks. Follow `html.dark` so the
 * asset always matches the visible theme (avoids nested ThemeProvider drift).
 */
export function BrandLogo({ className, mark = false, seasonal = false }: BrandLogoProps) {
  const isDark = useHtmlDark();
  const { decorationsVisible, effectsAllowed } = useSeasonal();
  const useSeasonalMark = mark && seasonal && decorationsVisible;
  const showWordmarkHat = !mark && seasonal && decorationsVisible;
  const src = mark
    ? useSeasonalMark
      ? isDark
        ? SEASONAL_ICON_PATHS.markWhite
        : SEASONAL_ICON_PATHS.markBlack
      : isDark
        ? "/brand/bugricer-mark-white.png"
        : "/brand/bugricer-mark-black.png"
    : isDark
      ? "/brand/bugricer-wordmark-white.png"
      : "/brand/bugricer-wordmark-black.png";

  return (
    <span
      className={cn(
        "inline-flex items-center justify-start overflow-visible",
        className
      )}
    >
      <span className="relative inline-flex h-full max-w-full overflow-visible">
        <img
          src={src}
          alt="BugRicer"
          className="h-full w-auto max-h-full max-w-full object-contain object-left"
          decoding="async"
        />
        {showWordmarkHat ? <LogoSantaHat animate={effectsAllowed} /> : null}
      </span>
    </span>
  );
}
