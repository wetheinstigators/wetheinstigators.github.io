import { useEffect, useRef } from 'preact/hooks';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Challenge } from '../lib/types';
import { MAP_TILE_URL } from '../lib/supabase';

interface Props {
  challenges: Challenge[];
  selectedId: string | null;
  onSelect: (challenge: Challenge) => void;
  center: [number, number];
  radiusMeters: number;
  pickingPin: boolean;
  pickedCoords: [number, number] | null;
  onPickCoords: (lat: number, lng: number) => void;
}

function pinColors(status: Challenge['status']): { fill: string; stroke: string; radius: number } {
  if (status === 'completed_legacy') {
    return { fill: '#f59e0b', stroke: '#78350f', radius: 9 };
  }
  if (status === 'open_undated') {
    return { fill: '#fb923c', stroke: '#9a3412', radius: 11 };
  }
  return { fill: '#16a34a', stroke: '#14532d', radius: 12 };
}

export function MapView({
  challenges,
  selectedId,
  onSelect,
  center,
  radiusMeters,
  pickingPin,
  pickedCoords,
  onPickCoords,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pulseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const radiusLayerRef = useRef<L.Circle | null>(null);
  const pickMarkerRef = useRef<L.CircleMarker | null>(null);

  const pickingRef = useRef(pickingPin);
  pickingRef.current = pickingPin;
  const onPickRef = useRef(onPickCoords);
  onPickRef.current = onPickCoords;
  const challengesRef = useRef(challenges);
  challengesRef.current = challenges;

  useEffect(function () {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: center,
      zoom: 13,
      preferCanvas: true,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer(MAP_TILE_URL, {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = group;

    map.on('click', function (ev: L.LeafletMouseEvent) {
      if (pickingRef.current) {
        onPickRef.current(ev.latlng.lat, ev.latlng.lng);
      }
    });

    return function () {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      radiusLayerRef.current = null;
      pickMarkerRef.current = null;
    };
  }, []);

  // Re-center map & smoothly adjust zoom when center or radius changes
  useEffect(
    function () {
      const map = mapRef.current;
      if (!map) return;

      if (radiusLayerRef.current) {
        map.removeLayer(radiusLayerRef.current);
        radiusLayerRef.current = null;
      }

      if (radiusMeters < 50000) {
        const circle = L.circle(center, {
          radius: radiusMeters,
          color: '#15803d',
          weight: 1.5,
          dashArray: '5, 5',
          fillColor: '#22c55e',
          fillOpacity: 0.06,
          interactive: false,
        }).addTo(map);
        radiusLayerRef.current = circle;
      }

      const targetZoom =
        radiusMeters <= 500
          ? 15
          : radiusMeters <= 1000
            ? 14
            : radiusMeters <= 2000
              ? 13
              : radiusMeters <= 5000
                ? 12
                : 12;

      map.setView(center, targetZoom, { animate: true });
    },
    [center[0], center[1], radiusMeters]
  );

  // Render Challenge pins (Active Raids, Undated Open Beacons, Raid Legacies)
  useEffect(
    function () {
      const group = layerRef.current;
      if (!group) return;
      group.clearLayers();

      for (let i = 0; i < challenges.length; i++) {
        const ch = challenges[i];
        const style = pinColors(ch.status);
        const isSelected = ch.id === selectedId;

        const marker = L.circleMarker([ch.lat, ch.lng], {
          radius: isSelected ? style.radius + 4 : style.radius,
          fillColor: style.fill,
          color: isSelected ? '#111827' : style.stroke,
          weight: isSelected ? 3.5 : 2,
          opacity: 1,
          fillOpacity: ch.status === 'completed_legacy' ? 0.88 : 0.92,
        });

        const statusTag =
          ch.status === 'completed_legacy'
            ? 'Raid Legacy'
            : ch.status === 'open_undated'
              ? 'Open Beacon (Needs Date)'
              : 'Active Raid';

        marker.bindTooltip(ch.title + ' — ' + statusTag, { direction: 'top', offset: [0, -8] });
        marker.on('click', function () {
          if (pickingRef.current) {
            onPickRef.current(ch.lat, ch.lng);
            return;
          }
          onSelect(ch);
        });
        marker.addTo(group);
      }
    },
    [challenges, selectedId]
  );

  // Render temporary pin-picker preview marker when user is picking a Beacon spot on map
  useEffect(
    function () {
      const map = mapRef.current;
      if (!map) return;

      if (pickMarkerRef.current) {
        map.removeLayer(pickMarkerRef.current);
        pickMarkerRef.current = null;
      }

      if (pickingPin && pickedCoords) {
        const m = L.circleMarker(pickedCoords, {
          radius: 13,
          fillColor: '#2563eb',
          color: '#ffffff',
          weight: 3,
          opacity: 1,
          fillOpacity: 0.95,
          interactive: false,
        }).addTo(map);
        pickMarkerRef.current = m;
      }
    },
    [pickingPin, pickedCoords ? pickedCoords[0] : 0, pickedCoords ? pickedCoords[1] : 0]
  );

  // Subtle HTML5 Canvas 2D pulse ring on Green-Light Active/Scheduled Raids
  useEffect(
    function () {
      const canvas = pulseCanvasRef.current;
      const map = mapRef.current;
      if (!canvas || !map) return;

      let rafId = 0;
      let startTs = Date.now();

      function syncCanvasSize() {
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

      syncCanvasSize();
      window.addEventListener('resize', syncCanvasSize);

      function draw() {
        if (!canvas || !map) return;
        if (document.hidden) {
          rafId = window.requestAnimationFrame(draw);
          return;
        }
        syncCanvasSize();
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);

        const list = challengesRef.current;
        const t = ((Date.now() - startTs) % 2400) / 2400; // 0..1 smooth 2.4s wave

        for (let i = 0; i < list.length; i++) {
          const ch = list[i];
          if (ch.status !== 'scheduled' && ch.status !== 'active_raid') continue;
          const pt = map.latLngToContainerPoint([ch.lat, ch.lng]);
          const phase = (t + (i % 3) * 0.25) % 1;
          const radius = 12 + phase * 18;
          const alpha = (1 - phase) * 0.55;

          ctx.beginPath();
          ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(22, 163, 74, ' + alpha.toFixed(3) + ')';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }

        // Also pulse the picked pin lightly when placing a Beacon
        if (pickingRef.current && pickMarkerRef.current) {
          const ll = pickMarkerRef.current.getLatLng();
          const pt = map.latLngToContainerPoint(ll);
          const radius = 14 + t * 18;
          const alpha = (1 - t) * 0.65;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(37, 99, 235, ' + alpha.toFixed(3) + ')';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }

        rafId = window.requestAnimationFrame(draw);
      }

      rafId = window.requestAnimationFrame(draw);
      return function () {
        if (rafId) window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', syncCanvasSize);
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
        aria-label="Hyper-local challenge map"
      />
      <canvas ref={pulseCanvasRef} class="pulse-overlay" aria-hidden="true" />
    </div>
  );
}
