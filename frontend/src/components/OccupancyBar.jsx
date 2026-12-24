import React from 'react';
import { StatusBadge } from './ui/Badge';

export function OccupancyBar({ occupancy, compact = false }) {
  if (!occupancy) return <span className="text-[12px] text-[#9A9E98]">No occupancy data</span>;
  const { total_seats, occupied_seats, reserved_seats = 0, available_seats, occupancy_pct, occupancy_status } = occupancy;

  const barColor =
    occupancy_status === 'full' || occupancy_status === 'out_of_service'
      ? '#773F45'
      : occupancy_status === 'nearly_full'
      ? '#B58A3B'
      : '#344638';

  if (compact) {
    return (
      <div className="min-w-[140px]">
        <div className="flex items-center justify-between font-mono text-[11.5px] mb-1">
          <span className="font-semibold text-[#252923]">{occupied_seats}/{total_seats}</span>
          <span className="text-[#777C75]">{occupancy_pct}%</span>
        </div>
        <div className="h-1.5 bg-[#EAE8E0] rounded-[3px] overflow-hidden flex">
          <div style={{ width: `${Math.min(100, (occupied_seats / total_seats) * 100)}%`, background: barColor }} />
          {reserved_seats > 0 && (
            <div style={{ width: `${Math.min(100, (reserved_seats / total_seats) * 100)}%`, background: '#B59A61' }} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="font-mono text-[26px] font-semibold text-[#252923] leading-none tabular-nums">
            {occupied_seats}
          </span>
          <span className="font-mono text-[14px] text-[#777C75]">/ {total_seats} seats</span>
        </div>
        <StatusBadge status={occupancy_status} />
      </div>

      <div className="h-3 bg-[#EAE8E0] rounded-[4px] overflow-hidden flex border border-[#DEDCD3]">
        <div
          className="transition-all"
          style={{ width: `${Math.min(100, (occupied_seats / total_seats) * 100)}%`, background: barColor }}
        />
        {reserved_seats > 0 && (
          <div
            className="transition-all"
            style={{ width: `${Math.min(100, (reserved_seats / total_seats) * 100)}%`, background: '#B59A61' }}
            title={`${reserved_seats} reserved`}
          />
        )}
      </div>

      <div className="grid grid-cols-4 gap-2 text-center">
        <div className="p-2 rounded-[5px] bg-[#F6F4EE] border border-[#EAE8E0]">
          <div className="font-mono text-[15px] font-semibold text-[#252923]">{total_seats}</div>
          <div className="text-[10.5px] text-[#777C75]">Total</div>
        </div>
        <div className="p-2 rounded-[5px] bg-[#F6F4EE] border border-[#EAE8E0]">
          <div className="font-mono text-[15px] font-semibold text-[#344638]">{occupied_seats}</div>
          <div className="text-[10.5px] text-[#777C75]">Occupied</div>
        </div>
        <div className="p-2 rounded-[5px] bg-[#F6F4EE] border border-[#EAE8E0]">
          <div className="font-mono text-[15px] font-semibold text-[#7F6836]">{reserved_seats}</div>
          <div className="text-[10.5px] text-[#777C75]">Reserved</div>
        </div>
        <div className="p-2 rounded-[5px] bg-[#E5EAE1]/70 border border-[#CBD5C5]">
          <div className="font-mono text-[15px] font-semibold text-[#344638]">{available_seats}</div>
          <div className="text-[10.5px] text-[#344638]">Available</div>
        </div>
      </div>
    </div>
  );
}
