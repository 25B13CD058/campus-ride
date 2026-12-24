import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPinOff } from 'lucide-react';

/**
 * Displays verified stop coordinates and route sequence on Leaflet.
 * Strictly honest about live telemetry: when gpsAvailable is false (default),
 * no fabricated bus marker is drawn and an explicit "Location unavailable" notice appears.
 */
export function RouteMap({
  stops = [],
  gpsAvailable = false,
  busLocation = null,
  height = '320px',
  routeLabel = '',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);

  const validStops = (stops || []).filter(
    (s) => typeof s.latitude === 'number' && typeof s.longitude === 'number'
  );

  useEffect(() => {
    if (!containerRef.current || validStops.length === 0) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const center = [validStops[0].latitude, validStops[0].longitude];
    const map = L.map(containerRef.current, {
      center,
      zoom: 13,
      scrollWheelZoom: false,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18,
      className: 'grayscale-[35%] contrast-[0.95]',
    }).addTo(map);

    const coords = validStops.map((s) => [s.latitude, s.longitude]);
    if (coords.length > 1) {
      L.polyline(coords, {
        color: '#344638',
        weight: 3,
        opacity: 0.9,
        dashArray: '6, 5',
      }).addTo(map);
    }

    validStops.forEach((s, idx) => {
      const isLast = idx === validStops.length - 1;
      const bg = isLast ? '#B59A61' : '#344638';
      const icon = L.divIcon({
        className: 'campusride-stop-marker',
        html: `<div style="width:24px;height:24px;border-radius:6px;background:${bg};color:#FFFDF8;border:2px solid #FFFDF8;box-shadow:0 2px 6px rgba(37,41,35,0.28);display:flex;align-items:center;justify-content:center;font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:600;">${s.sequence_order ?? idx + 1}</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      L.marker([s.latitude, s.longitude], { icon })
        .addTo(map)
        .bindPopup(
          `<div style="font-family:Inter,sans-serif;min-width:160px;">
            <div style="font-family:'IBM Plex Mono',monospace;font-size:10px;color:#777C75;letter-spacing:0.04em;">${s.stop_code || 'STOP'} · #${s.sequence_order ?? idx + 1}</div>
            <div style="font-weight:600;color:#252923;margin:2px 0;">${s.name}</div>
            <div style="font-size:11.5px;color:#5C615B;">AM ${s.morning_time} · PM ${s.evening_time}</div>
            ${s.landmark ? `<div style="font-size:11px;color:#777C75;margin-top:2px;">${s.landmark}</div>` : ''}
          </div>`
        );
    });

    if (gpsAvailable && busLocation?.latitude && busLocation?.longitude) {
      const busIcon = L.divIcon({
        className: 'campusride-bus-marker',
        html: `<div style="padding:3px 7px;border-radius:5px;background:#773F45;color:#FFFDF8;border:2px solid #FFFDF8;font-family:'IBM Plex Mono',monospace;font-size:10px;font-weight:600;box-shadow:0 2px 8px rgba(37,41,35,0.3);">BUS</div>`,
        iconSize: [40, 22],
        iconAnchor: [20, 11],
      });
      L.marker([busLocation.latitude, busLocation.longitude], { icon: busIcon }).addTo(map);
      coords.push([busLocation.latitude, busLocation.longitude]);
    }

    const bounds = L.latLngBounds(coords);
    map.fitBounds(bounds, { padding: [34, 34] });
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [JSON.stringify(validStops), gpsAvailable, busLocation?.latitude, busLocation?.longitude]);

  return (
    <div className="border border-[#DEDCD3] rounded-[8px] overflow-hidden bg-[#FFFDF8]">
      {/* Honest telemetry banner */}
      <div className="px-4 py-2.5 bg-[#FAF8F2] border-b border-[#EAE8E0] flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <div className="flex items-center gap-2 text-[#5C615B]">
          {!gpsAvailable ? (
            <>
              <MapPinOff className="w-3.5 h-3.5 text-[#B58A3B] shrink-0" />
              <span>
                <strong className="text-[#252923] font-medium">Location unavailable:</strong> No live GPS transponder connected. Showing scheduled route stops only.
              </span>
            </>
          ) : (
            <span className="text-[#376142] font-medium">Live GPS transponder feed active</span>
          )}
        </div>
        {routeLabel && (
          <span className="font-mono text-[11px] text-[#344638] bg-[#E5EAE1] px-2 py-0.5 rounded-[4px] border border-[#CBD5C5]">
            {routeLabel}
          </span>
        )}
      </div>

      {validStops.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center text-center px-6 bg-[#EFECE3] text-[#777C75]"
          style={{ height }}
        >
          <MapPinOff className="w-6 h-6 mb-2 text-[#9A9E98]" />
          <div className="text-[13.5px] font-medium text-[#252923]">No stop coordinates recorded</div>
          <p className="text-[12px] mt-1 max-w-sm">
            Add latitude and longitude coordinates for stops on this route to display the corridor geometry.
          </p>
        </div>
      ) : (
        <div ref={containerRef} style={{ height, width: '100%' }} />
      )}
    </div>
  );
}
