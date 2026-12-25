import { useEffect, useRef, useState } from "react";
import { useHtmlDark } from "@/hooks/useHtmlDark";

type Layer = 0 | 1 | 2; // far, mid, near

interface Flake {
  x: number;
  y: number;
  layer: Layer;
  size: number;
  speed: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  crystal: boolean;
  rotation: number;
  spin: number;
}

/**
 * Per-layer tuning. Why these numbers: far flakes are small/slow/faint so the
 * page text stays readable; near flakes are rare so the effect reads as depth,
 * not noise. Speeds are px/second so motion is frame-rate independent.
 */
const LAYERS: Record<Layer, { share: number; size: [number, number]; speed: [number, number]; alpha: number; wind: number }> = {
  0: { share: 0.5, size: [1, 1.7], speed: [14, 24], alpha: 0.38, wind: 0.45 },
  1: { share: 0.38, size: [1.8, 2.7], speed: [26, 40], alpha: 0.58, wind: 0.75 },
  2: { share: 0.12, size: [3, 4.4], speed: [44, 62], alpha: 0.72, wind: 1 },
};

const MAX_DESKTOP = 70;
const MAX_MOBILE = 28;
const AREA_PER_FLAKE = 16000;
const MAX_DPR = 1.5;
const LOW_POWER_FRAME_MS = 1000 / 30;

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickLayer(): Layer {
  const r = Math.random();
  if (r < LAYERS[0].share) return 0;
  if (r < LAYERS[0].share + LAYERS[1].share) return 1;
  return 2;
}

function isLowPower(): boolean {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  return Boolean(
    nav.connection?.saveData ||
      (nav.hardwareConcurrency && nav.hardwareConcurrency <= 4) ||
      (nav.deviceMemory && nav.deviceMemory <= 4)
  );
}

function targetCount(width: number, height: number, lowPower: boolean): number {
  const cap = width < 768 ? MAX_MOBILE : MAX_DESKTOP;
  const n = Math.min(cap, Math.round((width * height) / AREA_PER_FLAKE));
  return Math.max(8, lowPower ? Math.round(n / 2) : n);
}

function makeFlake(width: number, height: number, spawnAnywhere: boolean): Flake {
  const layer = pickLayer();
  const cfg = LAYERS[layer];
  return {
    x: Math.random() * width,
    y: spawnAnywhere ? Math.random() * height : rand(-40, -8),
    layer,
    size: rand(cfg.size[0], cfg.size[1]),
    speed: rand(cfg.speed[0], cfg.speed[1]),
    swayAmp: rand(6, 18) * (layer + 1) * 0.5,
    swayFreq: rand(0.35, 0.9),
    swayPhase: Math.random() * Math.PI * 2,
    crystal: layer === 2 && Math.random() < 0.35,
    rotation: Math.random() * Math.PI * 2,
    spin: rand(-0.5, 0.5),
  };
}

/** Soft round flake sprite: drawn once, blitted many times (cheaper than arc + gradient per frame). */
function makeDotSprite(rgb: string, blur: boolean): HTMLCanvasElement {
  const s = 32;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const g = c.getContext("2d");
  if (!g) return c;
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, `rgba(${rgb},1)`);
  grad.addColorStop(blur ? 0.25 : 0.45, `rgba(${rgb},0.85)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  return c;
}

/** Six-armed ice crystal sprite for a handful of near flakes. */
function makeCrystalSprite(rgb: string): HTMLCanvasElement {
  const s = 48;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const g = c.getContext("2d");
  if (!g) return c;
  g.translate(s / 2, s / 2);
  g.strokeStyle = `rgba(${rgb},0.95)`;
  g.lineWidth = 2.2;
  g.lineCap = "round";
  const r = s / 2 - 4;
  for (let i = 0; i < 6; i++) {
    g.save();
    g.rotate((Math.PI / 3) * i);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -r);
    g.moveTo(0, -r * 0.55);
    g.lineTo(-r * 0.22, -r * 0.75);
    g.moveTo(0, -r * 0.55);
    g.lineTo(r * 0.22, -r * 0.75);
    g.stroke();
    g.restore();
  }
  return c;
}

/**
 * Full-viewport snowfall. Purely decorative: click-through, hidden from assistive
 * tech, paused while the tab is hidden, frame-capped on low-power devices.
 */
export default function SnowfallCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDark = useHtmlDark();
  const themeRef = useRef(isDark);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    themeRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const lowPower = isLowPower();
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    let flakes: Flake[] = [];
    let rafId = 0;
    let lastTs = 0;
    let elapsed = 0;
    let wind = 0;
    let windTarget = rand(-10, 10);
    let nextGustAt = rand(8, 12);
    let resizeTimer: ReturnType<typeof setTimeout> | undefined;

    let spritesDark = themeRef.current;
    const buildSprites = (dark: boolean) => {
      // Light mode: soft blue-grey so flakes are visible on near-white surfaces.
      const rgb = dark ? "255,255,255" : "148,170,198";
      return {
        far: makeDotSprite(rgb, true),
        dot: makeDotSprite(rgb, false),
        crystal: makeCrystalSprite(rgb),
      };
    };
    let sprites = buildSprites(spritesDark);

    const resize = () => {
      const prevW = width;
      const prevH = height;
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (flakes.length && prevW && prevH) {
        for (const f of flakes) {
          f.x = (f.x / prevW) * width;
          f.y = (f.y / prevH) * height;
        }
      }
      const want = targetCount(width, height, lowPower);
      if (flakes.length > want) flakes.length = want;
      while (flakes.length < want) flakes.push(makeFlake(width, height, true));
    };

    const draw = (dt: number) => {
      if (themeRef.current !== spritesDark) {
        spritesDark = themeRef.current;
        sprites = buildSprites(spritesDark);
      }

      elapsed += dt;
      if (elapsed >= nextGustAt) {
        windTarget = rand(-18, 18);
        nextGustAt = elapsed + rand(8, 12);
      }
      wind += (windTarget - wind) * Math.min(1, dt * 0.35);

      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        const cfg = LAYERS[f.layer];
        f.y += f.speed * dt;
        f.x += wind * cfg.wind * dt;
        f.rotation += f.spin * dt;
        const sway = Math.sin(elapsed * f.swayFreq + f.swayPhase) * f.swayAmp;
        const drawX = f.x + sway;

        if (f.y - f.size * 4 > height) {
          Object.assign(f, makeFlake(width, height, false));
          continue;
        }
        if (drawX < -30) f.x += width + 60;
        else if (drawX > width + 30) f.x -= width + 60;

        ctx.globalAlpha = cfg.alpha;
        if (f.crystal) {
          const s = f.size * 3.2;
          ctx.save();
          ctx.translate(drawX, f.y);
          ctx.rotate(f.rotation);
          ctx.drawImage(sprites.crystal, -s / 2, -s / 2, s, s);
          ctx.restore();
        } else {
          const s = f.size * 2.6;
          ctx.drawImage(f.layer === 0 ? sprites.far : sprites.dot, drawX - s / 2, f.y - s / 2, s, s);
        }
      }
      ctx.globalAlpha = 1;
    };

    const tick = (ts: number) => {
      rafId = requestAnimationFrame(tick);
      if (!lastTs) {
        lastTs = ts;
        return;
      }
      const delta = ts - lastTs;
      if (lowPower && delta < LOW_POWER_FRAME_MS) return;
      lastTs = ts;
      // Clamp so a long frame (GC, tab switch) never teleports flakes.
      draw(Math.min(delta, 50) / 1000);
    };

    const start = () => {
      if (rafId) return;
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(rafId);
      rafId = 0;
    };

    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 150);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") start();
      else stop();
    };

    resize();
    if (document.visibilityState === "visible") start();
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    const fadeIn = requestAnimationFrame(() => setVisible(true));

    return () => {
      stop();
      cancelAnimationFrame(fadeIn);
      clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      flakes = [];
      ctx.clearRect(0, 0, width, height);
      canvas.width = 0;
      canvas.height = 0;
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-seasonal-snow=""
      className="pointer-events-none fixed inset-0 z-[45] select-none transition-opacity duration-[1200ms] ease-out print:hidden"
      style={{ opacity: visible ? 1 : 0 }}
    />
  );
}
