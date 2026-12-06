import { useEffect, useRef } from 'preact/hooks';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Challenge } from '../lib/types';
import { MAP_TILE_URL } from '../lib/supabase';

interface Props {
  challenges: Challenge[];
  selectedId: string | null;
  onSelect: (challenge: Challenge) => void;
  playerPos: [number, number] | null;
  fallbackCenter: [number, number];
  fitTrigger: number;
  radiusMeters: number;
  pickingPin: boolean;
  pickedCoords: [number, number] | null;
  onPickCoords: (lat: number, lng: number) => void;
}

function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const h = s1 * s1 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * s2 * s2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function drawTeardrop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fillTop: string,
  fillBottom: string,
  strokeColor: string,
  strokeWidth: number,
  shadowAlpha: number
) {
  const headY = y - r * 1.15;
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, ' + shadowAlpha + ')';
  ctx.shadowBlur = r * 0.65;
  ctx.shadowOffsetY = 3;

  const grad = ctx.createLinearGradient(x, headY - r, x, y);
  grad.addColorStop(0, fillTop);
  grad.addColorStop(1, fillBottom);

  ctx.beginPath();
  ctx.arc(x, headY, r, Math.PI * 0.2, Math.PI * 0.8, true);
  ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = strokeWidth;
  ctx.strokeStyle = strokeColor;
  ctx.stroke();

  // Subtle top glossy highlight on larger joinable pins
  if (r >= 15) {
    ctx.beginPath();
    ctx.ellipse(x, headY - r * 0.42, r * 0.52, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.fill();
  }
  ctx.restore();
}

function drawGlyph(ctx: CanvasRenderingContext2D, ch: Challenge, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (ch.status === 'completed_legacy') {
    // Minimalist trophy cup silhouette
    const s = r * 0.52;
    ctx.beginPath();
    ctx.moveTo(cx - s, cy - s * 0.7);
    ctx.lineTo(cx + s, cy - s * 0.7);
    ctx.quadraticCurveTo(cx + s * 0.85, cy + s * 0.3, cx, cy + s * 0.35);
    ctx.quadraticCurveTo(cx - s * 0.85, cy + s * 0.3, cx - s, cy - s * 0.7);
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy + s * 0.3);
    ctx.lineTo(cx, cy + s * 0.85);
    ctx.moveTo(cx - s * 0.55, cy + s * 0.85);
    ctx.lineTo(cx + s * 0.55, cy + s * 0.85);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (ch.status === 'open_undated') {
    // Bold '?' spark glyph for undated joinable ideas
    ctx.font = '800 ' + Math.round(r * 1.15) + 'px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', cx, cy + 1);
    ctx.restore();
    return;
  }

  // Activity glyph based on template / NHS step
  const key = (ch.template_key || '').toLowerCase() + ' ' + ch.title.toLowerCase();
  const s = r * 0.5;
  ctx.lineWidth = Math.max(1.8, r * 0.14);

  if (key.indexOf('bike') !== -1 || key.indexOf('fix') !== -1 || key.indexOf('repair') !== -1) {
    // Wrench glyph
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.75, cy + s * 0.75);
    ctx.lineTo(cx + s * 0.4, cy - s * 0.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + s * 0.45, cy - s * 0.45, s * 0.38, 0.4, Math.PI * 1.85);
    ctx.stroke();
  } else if (
    key.indexOf('litter') !== -1 ||
    key.indexOf('park') !== -1 ||
    key.indexOf('garden') !== -1 ||
    key.indexOf('tree') !== -1 ||
    key.indexOf('green') !== -1 ||
    key.indexOf('canal') !== -1
  ) {
    // Leaf glyph
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.7, cy + s * 0.7);
    ctx.quadraticCurveTo(cx - s * 0.8, cy - s * 0.7, cx + s * 0.75, cy - s * 0.75);
    ctx.quadraticCurveTo(cx + s * 0.7, cy + s * 0.8, cx - s * 0.7, cy + s * 0.7);
    ctx.fill();
    ctx.strokeStyle = ch.status === 'active_raid' ? '#52838c' : '#15803d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.55, cy + s * 0.55);
    ctx.lineTo(cx + s * 0.35, cy - s * 0.35);
    ctx.stroke();
  } else if (
    key.indexOf('walk') !== -1 ||
    key.indexOf('run') !== -1 ||
    key.indexOf('active') !== -1 ||
    ch.nhs_steps.indexOf(2) !== -1
  ) {
    // Bolt / active energy glyph
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.2, cy - s * 0.95);
    ctx.lineTo(cx - s * 0.6, cy + s * 0.1);
    ctx.lineTo(cx + s * 0.05, cy + s * 0.1);
    ctx.lineTo(cx - s * 0.2, cy + s * 0.95);
    ctx.lineTo(cx + s * 0.6, cy - s * 0.12);
    ctx.lineTo(cx - s * 0.05, cy - s * 0.12);
    ctx.closePath();
    ctx.fill();
  } else {
    // 4-point community spark star
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.95);
    ctx.quadraticCurveTo(cx, cy, cx + s * 0.95, cy);
    ctx.quadraticCurveTo(cx, cy, cx, cy + s * 0.95);
    ctx.quadraticCurveTo(cx, cy, cx - s * 0.95, cy);
    ctx.quadraticCurveTo(cx, cy, cx, cy - s * 0.95);
    ctx.fill();
  }

  ctx.restore();
}

export function MapView({
  challenges,
  selectedId,
  onSelect,
  playerPos,
  fallbackCenter,
  fitTrigger,
  radiusMeters,
  pickingPin,
  pickedCoords,
  onPickCoords,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const hitLayerRef = useRef<L.LayerGroup | null>(null);
  const radiusLayerRef = useRef<L.Circle | null>(null);

  const challengesRef = useRef(challenges);
  challengesRef.current = challenges;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const playerPosRef = useRef(playerPos);
  playerPosRef.current = playerPos;
  const pickingRef = useRef(pickingPin);
  pickingRef.current = pickingPin;
  const pickedCoordsRef = useRef(pickedCoords);
  pickedCoordsRef.current = pickedCoords;
  const onPickRef = useRef(onPickCoords);
  onPickRef.current = onPickCoords;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // Initialize full-screen Leaflet map with Option C warm sunlit Voyager tiles
  useEffect(function () {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: playerPos || fallbackCenter,
      zoom: 13,
      minZoom: 4,
      preferCanvas: true,
      zoomControl: false,
      attributionControl: true,
    });

    L.tileLayer(MAP_TILE_URL, {
      subdomains: 'abc',
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &amp; <a href="https://www.hotosm.org/">HOT</a>',
    }).addTo(map);

    const hitGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    hitLayerRef.current = hitGroup;

    map.on('click', function (ev: L.LeafletMouseEvent) {
      if (pickingRef.current) {
        onPickRef.current(ev.latlng.lat, ev.latlng.lng);
      }
    });

    return function () {
      map.remove();
      mapRef.current = null;
      hitLayerRef.current = null;
      radiusLayerRef.current = null;
    };
  }, []);

  // Auto-center on player & zoom out JUST enough to frame 5–10 nearest beacons
  useEffect(
    function () {
      const map = mapRef.current;
      if (!map) return;

      const anchor = playerPos || fallbackCenter;
      const list = challengesRef.current;

      if (radiusLayerRef.current) {
        map.removeLayer(radiusLayerRef.current);
        radiusLayerRef.current = null;
      }

      if (radiusMeters < 50000) {
        radiusLayerRef.current = L.circle(anchor, {
          radius: radiusMeters,
          color: '#16a34a',
          weight: 2,
          dashArray: '6, 6',
          fillColor: '#22c55e',
          fillOpacity: 0.05,
          interactive: false,
        }).addTo(map);
      }

      if (list.length > 0 && radiusMeters >= 50000) {
        const sorted = list
          .map(function (c) {
            return { c: c, d: haversineKm(anchor[0], anchor[1], c.lat, c.lng) };
          })
          .sort(function (a, b) {
            return a.d - b.d;
          });

        // Frame the nearest 5-10 beacons (target up to 8) while keeping player dead-center!
        const targetCount = Math.min(sorted.length, 8);
        let maxDLat = 0.0045;
        let maxDLng = 0.0055;
        for (let i = 0; i < targetCount; i++) {
          const item = sorted[i].c;
          maxDLat = Math.max(maxDLat, Math.abs(item.lat - anchor[0]) * 1.18);
          maxDLng = Math.max(maxDLng, Math.abs(item.lng - anchor[1]) * 1.18);
        }

        const bounds = L.latLngBounds(
          [anchor[0] - maxDLat, anchor[1] - maxDLng],
          [anchor[0] + maxDLat, anchor[1] + maxDLng]
        );
        map.fitBounds(bounds, {
          paddingTopLeft: [40, 68],
          paddingBottomRight: [40, 96],
          maxZoom: 15,
          animate: true,
        });
      } else if (radiusMeters < 50000) {
        const z = radiusMeters <= 500 ? 15 : radiusMeters <= 1000 ? 14 : radiusMeters <= 2000 ? 13 : 12;
        map.setView(anchor, z, { animate: true });
      } else {
        map.setView(anchor, 13, { animate: true });
      }
    },
    [fitTrigger, radiusMeters]
  );

  // Invisible >=44px Leaflet hit targets so tapping any Canvas game pin is effortless on iPhone 5
  useEffect(
    function () {
      const group = hitLayerRef.current;
      if (!group) return;
      group.clearLayers();

      // Sort so joinable open beacons sit on top of hit stack
      const ordered = challenges.slice().sort(function (a, b) {
        const rank = function (s: Challenge['status']) {
          if (s === 'completed_legacy') return 0;
          if (s === 'active_raid') return 1;
          return 2;
        };
        return rank(a.status) - rank(b.status);
      });

      for (let i = 0; i < ordered.length; i++) {
        const ch = ordered[i];
        const isJoinable = ch.status === 'open_undated' || ch.status === 'scheduled';
        const marker = L.circleMarker([ch.lat, ch.lng], {
          radius: isJoinable ? 24 : 18,
          opacity: 0,
          fillOpacity: 0,
          weight: 0,
        });
        marker.on('click', function () {
          if (pickingRef.current) {
            onPickRef.current(ch.lat, ch.lng);
            return;
          }
          onSelectRef.current(ch);
        });
        marker.addTo(group);
      }
    },
    [challenges]
  );

  // Hardware-accelerated HTML5 Canvas 2D Game Pin + Pulsing Open Beacons + Player Radar Renderer
  useEffect(
    function () {
      const canvas = gameCanvasRef.current;
      const map = mapRef.current;
      if (!canvas || !map) return;

      let rafId = 0;
      const startTs = Date.now();

      function syncSize() {
        if (!canvas || !containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(1, Math.round(rect.width));
        const h = Math.max(1, Math.round(rect.height));
        if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
          canvas.width = w * dpr;
          canvas.height = h * dpr;
          canvas.style.width = w + 'px';
          canvas.style.height = h + 'px';
        }
      }

      function renderFrame() {
        if (!canvas || !map) return;
        syncSize();
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const vw = canvas.width / dpr;
        const vh = canvas.height / dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, vw, vh);

        const elapsed = Date.now() - startTs;
        const wave = (elapsed % 2200) / 2200;

        // 1. Player Live GPS Cyan Radar Disc
        const pPos = playerPosRef.current;
        if (pPos) {
          const pt = map.latLngToContainerPoint(pPos);
          const breath = 0.5 + 0.5 * Math.sin(elapsed / 650);

          // Outer translucent cyan radar field
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 24 + breath * 6, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(14, 165, 233, 0.16)';
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = 'rgba(14, 165, 233, 0.42)';
          ctx.stroke();

          // Inner bright cyan ring
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 13, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.fill();

          // Solid player core
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 7.5, 0, Math.PI * 2);
          ctx.fillStyle = '#0284c7';
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
        }

        // Painter's order: Legacy (quietest) -> Active/Ongoing (subdued) -> Joinable Open/Scheduled (BIG & PULSING!)
        const list = challengesRef.current;
        const layers: Challenge[][] = [[], [], []];
        for (let i = 0; i < list.length; i++) {
          const ch = list[i];
          if (ch.status === 'completed_legacy') layers[0].push(ch);
          else if (ch.status === 'active_raid') layers[1].push(ch);
          else layers[2].push(ch);
        }

        const selId = selectedIdRef.current;

        // 2. Quiet matte-gold Raid Legacies (NO pulse, NO loud halo)
        for (let i = 0; i < layers[0].length; i++) {
          const ch = layers[0][i];
          const pt = map.latLngToContainerPoint([ch.lat, ch.lng]);
          if (pt.x < -40 || pt.x > vw + 40 || pt.y < -40 || pt.y > vh + 50) continue;
          const isSel = ch.id === selId;
          const r = isSel ? 13 : 10.5;
          drawTeardrop(ctx, pt.x, pt.y, r, '#d4a63a', '#a17415', isSel ? '#111827' : '#fff8e1', isSel ? 2.5 : 1.8, 0.25);
          drawGlyph(ctx, ch, pt.x, pt.y - r * 1.15, r);
        }

        // 3. Calm muted-teal Active / Ongoing Raids (smaller, NO pulse)
        for (let i = 0; i < layers[1].length; i++) {
          const ch = layers[1][i];
          const pt = map.latLngToContainerPoint([ch.lat, ch.lng]);
          if (pt.x < -40 || pt.x > vw + 40 || pt.y < -40 || pt.y > vh + 50) continue;
          const isSel = ch.id === selId;
          const r = isSel ? 13.5 : 11.5;
          drawTeardrop(ctx, pt.x, pt.y, r, '#60969e', '#3f6c74', isSel ? '#111827' : '#e0f2f1', isSel ? 2.5 : 1.8, 0.25);
          drawGlyph(ctx, ch, pt.x, pt.y - r * 1.15, r);
        }

        // 4. BIG PULSING Open Joinable Beacons (open_undated + scheduled recruiting squads!)
        for (let i = 0; i < layers[2].length; i++) {
          const ch = layers[2][i];
          const pt = map.latLngToContainerPoint([ch.lat, ch.lng]);
          if (pt.x < -60 || pt.x > vw + 60 || pt.y < -60 || pt.y > vh + 70) continue;

          const isSel = ch.id === selId;
          const isUndated = ch.status === 'open_undated';
          const r = isSel ? 19.5 : 17;
          const headY = pt.y - r * 1.15;

          // Two staggered concentric glowing pulse rings around the pin head
          for (let w = 0; w < 2; w++) {
            const p = (wave + w * 0.5 + (i % 3) * 0.16) % 1;
            const pulseR = r + 3 + p * 22;
            const alpha = (1 - p) * 0.62;
            ctx.beginPath();
            ctx.arc(pt.x, headY, pulseR, 0, Math.PI * 2);
            ctx.strokeStyle = isUndated
              ? 'rgba(249, 115, 22, ' + alpha.toFixed(3) + ')'
              : 'rgba(22, 163, 74, ' + alpha.toFixed(3) + ')';
            ctx.lineWidth = 2.6;
            ctx.stroke();
          }

          // Soft luminous inner halo
          ctx.beginPath();
          ctx.arc(pt.x, headY, r + 4, 0, Math.PI * 2);
          ctx.fillStyle = isUndated ? 'rgba(251, 146, 60, 0.24)' : 'rgba(34, 197, 94, 0.24)';
          ctx.fill();

          if (isUndated) {
            drawTeardrop(ctx, pt.x, pt.y, r, '#fb923c', '#ea580c', isSel ? '#111827' : '#ffffff', isSel ? 3 : 2.5, 0.36);
          } else {
            drawTeardrop(ctx, pt.x, pt.y, r, '#22c55e', '#15803d', isSel ? '#111827' : '#ffffff', isSel ? 3 : 2.5, 0.36);
          }
          drawGlyph(ctx, ch, pt.x, headY, r);
        }

        // 5. Interactive Pin-Picker Drop Pin (when placing a new Challenge)
        if (pickingRef.current && pickedCoordsRef.current) {
          const pt = map.latLngToContainerPoint(pickedCoordsRef.current);
          const r = 18;
          const headY = pt.y - r * 1.15;
          const p = wave;
          ctx.beginPath();
          ctx.arc(pt.x, headY, r + 4 + p * 20, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(37, 99, 235, ' + ((1 - p) * 0.7).toFixed(3) + ')';
          ctx.lineWidth = 3;
          ctx.stroke();

          drawTeardrop(ctx, pt.x, pt.y, r, '#3b82f6', '#1d4ed8', '#ffffff', 2.8, 0.4);
          ctx.fillStyle = '#ffffff';
          ctx.font = '800 18px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('+', pt.x, headY + 1);
        }
      }

      function tick() {
        if (!document.hidden) {
          renderFrame();
        }
        rafId = window.requestAnimationFrame(tick);
      }

      map.on('move zoom viewreset', renderFrame);
      window.addEventListener('resize', syncSize);
      rafId = window.requestAnimationFrame(tick);

      return function () {
        if (rafId) window.cancelAnimationFrame(rafId);
        map.off('move zoom viewreset', renderFrame);
        window.removeEventListener('resize', syncSize);
      };
    },
    []
  );

  return (
    <div class="map-wrap">
      <div
        ref={containerRef}
        class={'map-canvas' + (pickingPin ? ' picking-cursor' : '')}
        role="region"
        aria-label="We the Instigators full-screen challenge map"
      />
      <canvas ref={gameCanvasRef} class="game-overlay-canvas" aria-hidden="true" />
    </div>
  );
}
