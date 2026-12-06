import { useEffect, useRef } from 'preact/hooks';

interface Props {
  active: boolean;
  onDone: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rot: number;
  vrot: number;
  life: number;
}

const PALETTE = ['#f59e0b', '#16a34a', '#0ea5e9', '#9333ea', '#ea580c', '#0d9488', '#fde047'];

export function CelebrationCanvas({ active, onDone }: Props) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(
    function () {
      if (!active) return;
      const canvas = ref.current;
      if (!canvas) return;

      const w = window.innerWidth || 320;
      const h = window.innerHeight || 568;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.scale(dpr, dpr);

      const particles: Particle[] = [];
      const count = 64;
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
        const speed = 4 + Math.random() * 7.5;
        particles.push({
          x: w * (0.25 + Math.random() * 0.5),
          y: h * 0.55,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          size: 5 + Math.random() * 5,
          color: PALETTE[i % PALETTE.length],
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.25,
          life: 1,
        });
      }

      let rafId = 0;
      const started = Date.now();
      const durationMs = 2600;

      function tick() {
        if (!ctx) return;
        const elapsed = Date.now() - started;
        ctx.clearRect(0, 0, w, h);

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.18;
          p.vx *= 0.99;
          p.rot += p.vrot;
          p.life = Math.max(0, 1 - elapsed / durationMs);

          ctx.save();
          ctx.globalAlpha = p.life;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
          ctx.restore();
        }

        if (elapsed < durationMs) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          ctx.clearRect(0, 0, w, h);
          onDone();
        }
      }

      rafId = window.requestAnimationFrame(tick);
      return function () {
        if (rafId) window.cancelAnimationFrame(rafId);
      };
    },
    [active]
  );

  if (!active) return null;

  return (
    <canvas
      ref={ref}
      class="celebration-canvas"
      aria-hidden="true"
    />
  );
}
