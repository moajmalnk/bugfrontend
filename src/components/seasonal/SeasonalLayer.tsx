import { useLocation } from "react-router-dom";
import { isSeasonalExcludedPath, useSeasonal } from "./SeasonalContext";
import SnowfallCanvas from "./SnowfallCanvas";
import NewYearBurst from "./NewYearBurst";

/** Lazy chunk: only downloaded while the season (or the New Year moment) is active. */
export default function SeasonalLayer({ suppressed = false }: { suppressed?: boolean }) {
  const { effectsAllowed, celebrateYear } = useSeasonal();
  const { pathname } = useLocation();
  const excluded = suppressed || isSeasonalExcludedPath(pathname);

  return (
    <>
      {effectsAllowed && !excluded ? <SnowfallCanvas /> : null}
      {celebrateYear !== null ? <NewYearBurst /> : null}
    </>
  );
}
