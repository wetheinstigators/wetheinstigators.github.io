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
  onMapPick?: (lat: number, lng: number) => void;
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

export function MapView({ challenges, selectedId, onSelect, center, onMapPick }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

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

    if (onMapPick) {
      map.on('click', function (ev: L.LeafletMouseEvent) {
        onMapPick(ev.latlng.lat, ev.latlng.lng);
      });
    }

    return function () {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(
    function () {
      if (mapRef.current) {
        mapRef.current.setView(center, mapRef.current.getZoom(), { animate: true });
      }
    },
    [center[0], center[1]]
  );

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
          fillOpacity: ch.status === 'completed_legacy' ? 0.85 : 0.92,
        });

        const statusTag =
          ch.status === 'completed_legacy'
            ? 'Raid Legacy'
            : ch.status === 'open_undated'
              ? 'Open Beacon (Needs Date)'
              : 'Active Raid';

        marker.bindTooltip(ch.title + ' — ' + statusTag, { direction: 'top', offset: [0, -8] });
        marker.on('click', function () {
          onSelect(ch);
        });
        marker.addTo(group);
      }
    },
    [challenges, selectedId]
  );

  return <div ref={containerRef} class="map-canvas" role="region" aria-label="Hyper-local challenge map" />;
}
