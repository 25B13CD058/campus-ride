import React from 'react';
import { Info } from 'lucide-react';
import { LiveFleetMap } from '../LiveFleetMap';
import type { FleetVehicleItem } from '../../types/phase1';

export interface FleetMapSectionProps {
  fleet: FleetVehicleItem[];
  selectedBusId?: number | null;
  onSelectBus?: (vehicle: FleetVehicleItem) => void;
  height?: string;
}

/**
 * Leaflet-backed fleet map section.
 * Explicitly labels demo/simulated positions so they are never mistaken for live GPS telemetry.
 */
export function FleetMapSection({
  fleet,
  selectedBusId,
  onSelectBus,
  height = '380px',
}: FleetMapSectionProps) {
  const hasSimulated = fleet.some((v) => v.gps_source === 'demo_scenario');

  return (
    <div className="space-y-2.5">
      <div className="px-3.5 py-2 rounded-[6px] bg-[#F4EFE1] border border-[#DFD2B0] text-[12px] text-[#7F6836] flex items-center gap-2">
        <Info className="w-4 h-4 shrink-0" />
        <span>
          {hasSimulated
            ? 'Leaflet integration active. Demonstration coordinates are simulated scenario positions — not live hardware GPS.'
            : 'Leaflet integration active. Displaying only device-reported GPS coordinates.'}
        </span>
      </div>
      <LiveFleetMap
        fleet={fleet}
        selectedBusId={selectedBusId}
        onSelectBus={onSelectBus}
        height={height}
      />
    </div>
  );
}
