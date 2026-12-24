import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { FleetVehicleItem } from '../../types/phase1';

export interface FleetOverviewTableProps {
  fleet: FleetVehicleItem[];
  onSelectVehicle?: (vehicle: FleetVehicleItem) => void;
  selectedVehicleId?: number | null;
}

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-[#E6EFE8] text-[#376142] border-[#C4DAC9]',
  in_progress: 'bg-[#344638] text-[#FFFDF8] border-[#344638]',
  delayed: 'bg-[#F7EFE0] text-[#8F6B24] border-[#E4D1A9]',
  stopped_unexpected: 'bg-[#F5ECEE] text-[#773F45] border-[#DEC6C9]',
  deviated: 'bg-[#F5ECEE] text-[#773F45] border-[#DEC6C9]',
  breakdown: 'bg-[#773F45] text-[#FFFDF8] border-[#773F45]',
  maintenance: 'bg-[#F7EFE0] text-[#8F6B24] border-[#E4D1A9]',
  reserve: 'bg-[#F0EEE6] text-[#4C514B] border-[#DEDCD3]',
  out_of_service: 'bg-[#F7E8E8] text-[#8C3737] border-[#E2C2C2]',
};

export function FleetOverviewTable({
  fleet,
  onSelectVehicle,
  selectedVehicleId,
}: FleetOverviewTableProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return fleet.filter((v) => {
      const effectiveStatus = v.trip?.status || v.status;
      if (statusFilter !== 'all') {
        if (statusFilter === 'full' && v.occupancy.occupancy_status !== 'full') return false;
        if (statusFilter !== 'full' && effectiveStatus !== statusFilter && v.status !== statusFilter) return false;
      }
      if (!q) return true;
      return (
        v.vehicle_code.toLowerCase().includes(q) ||
        v.registration_number.toLowerCase().includes(q) ||
        v.driver_name.toLowerCase().includes(q) ||
        v.route_code.toLowerCase().includes(q)
      );
    });
  }, [fleet, query, statusFilter]);

  return (
    <section className="bg-[#FFFDF8] border border-[#DEDCD3] rounded-[8px] shadow-[0_1px_2px_rgba(37,41,35,0.04)] overflow-hidden">
      <div className="px-5 py-4 border-b border-[#EAE8E0] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-[#252923]">Fleet Overview</h3>
          <p className="text-[12px] text-[#777C75] mt-0.5">
            Bus ID, assigned driver, corridor route, seating capacity, occupancy, and operational status
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#777C75] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search bus, driver, route…"
              className="pl-8 pr-3 py-1.5 text-[12.5px] bg-[#FFFDF8] border border-[#DEDCD3] rounded-[6px] w-48 sm:w-56 focus:outline-none focus:border-[#344638]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 text-[12.5px] bg-[#FFFDF8] border border-[#DEDCD3] rounded-[6px] focus:outline-none focus:border-[#344638]"
            aria-label="Filter fleet status"
          >
            <option value="all">All Statuses</option>
            <option value="in_progress">In Progress</option>
            <option value="delayed">Delayed</option>
            <option value="full">Full Capacity</option>
            <option value="breakdown">Breakdown</option>
            <option value="stopped_unexpected">Unexpected Stop</option>
            <option value="reserve">Reserve</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-[#F6F4EE] border-b border-[#DEDCD3] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#5C615B]">
              <th className="px-4 py-2.5">Bus ID</th>
              <th className="px-4 py-2.5">Driver</th>
              <th className="px-4 py-2.5">Route</th>
              <th className="px-4 py-2.5">Capacity</th>
              <th className="px-4 py-2.5">Occupancy</th>
              <th className="px-4 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE8E0] text-[13px]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[#777C75]">
                  No vehicles match the selected search or status filter.
                </td>
              </tr>
            ) : (
              filtered.map((v) => {
                const effStatus = v.trip?.status || v.status;
                const occ = v.occupancy;
                const barColor =
                  occ.occupancy_status === 'full' || v.status === 'breakdown'
                    ? '#773F45'
                    : occ.occupancy_status === 'nearly_full'
                    ? '#B58A3B'
                    : '#344638';
                const isSelected = selectedVehicleId === v.id;

                return (
                  <tr
                    key={v.id}
                    onClick={() => onSelectVehicle?.(v)}
                    className={`transition-colors ${onSelectVehicle ? 'cursor-pointer' : ''} ${
                      isSelected ? 'bg-[#E5EAE1]/60' : 'hover:bg-[#FAF8F2]'
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="font-mono text-[12.5px] font-semibold text-[#344638]">
                        {v.vehicle_code}
                      </div>
                      <div className="font-mono text-[11px] text-[#777C75]">
                        {v.registration_number}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#252923]">{v.driver_name}</div>
                      {v.driver_phone && (
                        <div className="font-mono text-[11px] text-[#777C75]">{v.driver_phone}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-[12px] font-medium text-[#252923]">
                        {v.route_code}
                      </div>
                      <div className="text-[11.5px] text-[#777C75] max-w-[200px] truncate">
                        {v.route_name}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[12.5px] text-[#252923] tabular-nums">
                      {occ.total_seats} seats
                    </td>
                    <td className="px-4 py-3 min-w-[155px]">
                      <div className="flex items-center justify-between font-mono text-[11.5px] mb-1">
                        <span className="font-semibold text-[#252923]">
                          {occ.occupied_seats}/{occ.total_seats}
                        </span>
                        <span className="text-[#777C75]">{occ.occupancy_pct}%</span>
                      </div>
                      <div className="h-1.5 bg-[#EAE8E0] rounded-[3px] overflow-hidden">
                        <div
                          className="h-full transition-all"
                          style={{
                            width: `${Math.min(100, occ.occupancy_pct)}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-[4px] border capitalize whitespace-nowrap ${
                          STATUS_STYLES[effStatus] || STATUS_STYLES.reserve
                        }`}
                      >
                        {effStatus.replace(/_/g, ' ')}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
