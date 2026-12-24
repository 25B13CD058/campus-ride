import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPinOff } from 'lucide-react';

/**
 * Interactive Fleet Map for the Bus Supervisor Central Control Portal.
 * Renders every bus at its actual latest reported GPS coordinate with honest
 * status coloring (olive=live, amber=unexpected stop/stale, burgundy=breakdown/deviated).
 */
export function LiveFleetMap({ fleet = [], onSelectBus, selectedBusId, height = '430px' }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);

  const busesWithCoords = (fleet || []).filter(
    (b) => typeof b.latitude === 'number' && typeof b.longitude === 'number'
  );

  useEffect(() => {
    if (!containerRef.current) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const defaultCenter = [17.055, 82.08]; // Aditya University Surampalem corridor
    const map = L.map(containerRef.current, {
      center: defaultCenter,
      zoom: 11,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18,
      className: 'grayscale-[30%] contrast-[0.95]',
    }).addTo(map);

    // Draw selected route polyline if a bus is selected
    const selected = fleet.find((b) => b.id === selectedBusId);
    if (selected?.stops?.length > 1) {
      const rCoords = selected.stops.map((s) => [s.latitude, s.longitude]);
      L.polyline(rCoords, { color: '#344638', weight: 3, dashArray: '6,5', opacity: 0.85 }).addTo(map);
      selected.stops.forEach((s) => {
        L.circleMarker([s.latitude, s.longitude], {
          radius: 4.5,
          fillColor: '#FFFDF8',
          color: '#344638',
          weight: 2,
          fillOpacity: 1,
        })
          .addTo(map)
          .bindTooltip(`${s.sequence_order}. ${s.name}`);
      });
    }

    const pts = [];
    busesWithCoords.forEach((b) => {
      const st = b.trip?.status || b.status;
      const isAlert = ['breakdown', 'deviated', 'stopped_unexpected'].includes(st) || b.active_emergencies > 0;
      const isStale = !b.gps_freshness?.is_live;
      const bg = isAlert ? '#773F45' : isStale ? '#B58A3B' : '#344638';
      const icon = L.divIcon({
        className: 'au-bus-marker',
        html: `<div style="padding:3px 7px;border-radius:5px;background:${bg};color:#FFFDF8;border:${selectedBusId === b.id ? '2.5px solid #B59A61' : '2px solid #FFFDF8'};font-family:'IBM Plex Mono',monospace;font-size:10.5px;font-weight:600;box-shadow:0 2px 8px rgba(37,41,35,0.32);white-space:nowrap;">${b.vehicle_code}</div>`,
        iconSize: [74, 24],
        iconAnchor: [37, 12],
      });
      const marker = L.marker([b.latitude, b.longitude], { icon }).addTo(map);
      marker.on('click', () => onSelectBus?.(b));
      marker.bindTooltip(
        `<div style="font-family:Inter,sans-serif;font-size:11.5px;"><strong>${b.registration_number}</strong><br/>${b.occupancy?.occupied_seats ?? 0}/${b.occupancy?.total_seats ?? 0} seats · ${b.gps_freshness?.label}</div>`,
        { direction: 'top' }
      );
      pts.push([b.latitude, b.longitude]);
    });

    if (pts.length > 0) {
      map.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 13 });
    }
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [JSON.stringify(busesWithCoords.map((b) => [b.id, b.latitude, b.longitude, b.status, b.trip?.status, b.gps_freshness?.gps_state])), selectedBusId]);

  return (
    <div className="border border-[#DEDCD3] rounded-[8px] overflow-hidden bg-[#FFFDF8]">
      <div className="px-4 py-2 bg-[#FAF8F2] border-b border-[#EAE8E0] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#5C615B]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[2px] bg-[#344638]" /> Live GPS</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[2px] bg-[#B58A3B]" /> Stale GPS</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[2px] bg-[#773F45]" /> Alert / Breakdown</span>
        </div>
        <span className="font-mono">{busesWithCoords.length} / {fleet.length} vehicles with coordinates</span>
      </div>
      {busesWithCoords.length === 0 ? (
        <div className="flex flex-col items-center justify-center bg-[#EFECE3] text-[#777C75]" style={{ height }}>
          <MapPinOff className="w-6 h-6 mb-2" />
          <div className="text-[13px] font-medium text-[#252923]">No active GPS signals received</div>
        </div>
      ) : (
        <div ref={containerRef} style={{ height, width: '100%' }} />
      )}
    </div>
  );
}
