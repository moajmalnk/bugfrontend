import { useEffect, useRef } from "react";
import confetti from "canvas-confetti";
import { toast } from "@/components/ui/use-toast";
import { useSeasonal } from "./SeasonalContext";

const COLORS = ["#fbbf24", "#f59e0b", "#ffffff", "#93c5fd", "#c4b5fd"];
const BURST_MS = 2600;

/**
 * One gentle firework moment for teammates who are online at 00:00 IST on 1 Jan.
 * Runs once per browser per year; the provider records completion.
 */
export default function NewYearBurst() {
  const { celebrateYear, finishCelebration, reducedMotion } = useSeasonal();
  const toastedYearRef = useRef<number | null>(null);

  useEffect(() => {
    if (celebrateYear === null) return;

    if (toastedYearRef.current !== celebrateYear) {
      toastedYearRef.current = celebrateYear;
      toast({
        title: `Happy New Year ${celebrateYear}`,
        description: "From all of us at BugRicer — here's to a calm, bug-free year.",
      });
    }

    if (reducedMotion) {
      finishCelebration();
      return;
    }

    const shoot = confetti.create(undefined, { resize: true, disableForReducedMotion: true });
    const base = { colors: COLORS, ticks: 220, gravity: 0.7, scalar: 0.9, zIndex: 46 };
    shoot({ ...base, particleCount: 60, spread: 70, startVelocity: 42, origin: { x: 0.15, y: 0.75 }, angle: 60 });
    shoot({ ...base, particleCount: 60, spread: 70, startVelocity: 42, origin: { x: 0.85, y: 0.75 }, angle: 120 });
    const center = setTimeout(() => {
      shoot({ ...base, particleCount: 80, spread: 110, startVelocity: 34, origin: { x: 0.5, y: 0.45 }, shapes: ["star"] });
    }, 650);
    const done = setTimeout(finishCelebration, BURST_MS);

    return () => {
      clearTimeout(center);
      clearTimeout(done);
      shoot.reset();
    };
  }, [celebrateYear, finishCelebration, reducedMotion]);

  return null;
}
