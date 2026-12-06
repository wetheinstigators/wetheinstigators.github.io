import { useEffect, useRef } from 'preact/hooks';

interface Props {
  score: number;
  size?: number;
  status: string;
}

export function ChargeRingCanvas({ score, size = 56, status }: Props) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(
    function () {
      const canvas = ref.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const r = size / 2 - 5;

      // Track ring
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#e5e7eb';
      ctx.lineWidth = 5;
      ctx.stroke();

      // Active progress arc
      const color =
        status === 'completed_legacy'
          ? '#b45309'
          : status === 'open_undated'
            ? '#d97706'
            : score >= 80
              ? '#15803d'
              : '#0284c7';

      const startAngle = -Math.PI / 2;
      const endAngle = startAngle + (Math.max(5, score) / 100) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, startAngle, endAngle);
      ctx.strokeStyle = color;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Center score text
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 13px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(status === 'completed_legacy' ? 'DONE' : score + '%', cx, cy);
    },
    [score, size, status]
  );

  return (
    <canvas
      ref={ref}
      width={size}
      height={size}
      style={{ width: size + 'px', height: size + 'px', display: 'block', flexShrink: 0 }}
      aria-label={'Squad readiness ' + score + ' percent'}
    />
  );
}
