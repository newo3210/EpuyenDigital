'use client';

import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import { esAR } from '@/i18n/es-AR';

const copy = esAR.registrations;

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

// escapeHtml - popup markup is HTML; labels and hrefs stay text.
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}

export type MapMarker = {
  id: string;
  latitude: number;
  longitude: number;
  label: string;
  href?: string;
  deceased?: boolean;
};

type LeafletMapProps = {
  markers: MapMarker[];
  fit?: boolean;
  zoom?: number;
};

const EPUYEN = { latitude: -42.23, longitude: -71.36 };

// Leaflet map - OSM tiles, one or many markers; loaded only in the browser.
export function LeafletMap({ markers, fit = false, zoom = 14 }: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let cancelled = false;
    let map: import('leaflet').Map | null = null;

    void (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !containerRef.current) return;

      const first = markers[0] ?? EPUYEN;
      map = L.map(containerRef.current).setView([first.latitude, first.longitude], zoom);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
      }).addTo(map);

      const bounds: [number, number][] = [];
      for (const marker of markers) {
        bounds.push([marker.latitude, marker.longitude]);
        const pin = L.circleMarker([marker.latitude, marker.longitude], {
          radius: 8,
          color: marker.deceased ? '#7c2d12' : '#1d4ed8',
          fillColor: marker.deceased ? '#ea580c' : '#3b82f6',
          fillOpacity: 0.9,
        }).addTo(map);
        const body = marker.href
          ? `<a href="${escapeHtml(marker.href)}">${escapeHtml(marker.label)}</a>${marker.deceased ? ` · ${copy.map.deceased}` : ''}`
          : `${escapeHtml(marker.label)}${marker.deceased ? ` · ${copy.map.deceased}` : ''}`;
        pin.bindPopup(body);
      }
      if (fit && bounds.length > 1) map.fitBounds(bounds, { padding: [24, 24] });
    })();

    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [fit, markers, zoom]);

  return <div ref={containerRef} className="h-72 w-full overflow-hidden rounded-lg border border-line" />;
}