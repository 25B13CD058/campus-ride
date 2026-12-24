import React from 'react';
import { Bus, CheckCircle2, Clock, Users, Armchair } from 'lucide-react';
import type { SupervisorPhase1Metrics } from '../../types/phase1';

interface MetricCardProps {
  label: string;
  value: number | string;
  sub: string;
  accent: 'olive' | 'success' | 'neutral' | 'gold' | 'burgundy';
  icon: React.ComponentType<{ className?: string }>;
}

const ACCENT_STYLES: Record<MetricCardProps['accent'], string> = {
  olive: 'text-[#344638] bg-[#E5EAE1] border-[#CFD8CA]',
  success: 'text-[#376142] bg-[#E6EFE8] border-[#C4DAC9]',
  neutral: 'text-[#4C514B] bg-[#F0EEE6] border-[#DEDCD3]',
  gold: 'text-[#7F6836] bg-[#F4EFE1] border-[#DFD2B0]',
  burgundy: 'text-[#773F45] bg-[#F5ECEE] border-[#DEC6C9]',
};

function MetricTile({ label, value, sub, accent, icon: Icon }: MetricCardProps) {
  return (
    <div className="bg-[#FFFDF8] border border-[#DEDCD3] rounded-[8px] p-4 shadow-[0_1px_2px_rgba(37,41,35,0.04)] flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-[11.5px] font-medium text-[#777C75] uppercase tracking-[0.04em]">
          {label}
        </div>
        <div className="font-mono text-[24px] font-semibold text-[#252923] mt-1.5 leading-none tabular-nums">
          {value}
        </div>
        <div className="text-[11.5px] text-[#777C75] mt-2 truncate">{sub}</div>
      </div>
      <div className={`w-9 h-9 rounded-[6px] border flex items-center justify-center shrink-0 ${ACCENT_STYLES[accent]}`}>
        <Icon className="w-4 h-4" />
      </div>
    </div>
  );
}

export interface SupervisorMetricsGridProps {
  metrics: SupervisorPhase1Metrics;
}

export function SupervisorMetricsGrid({ metrics }: SupervisorMetricsGridProps) {
  const totalSeats = metrics.occupiedSeats + metrics.availableSeats;
  const pct = totalSeats > 0 ? Math.round((metrics.occupiedSeats / totalSeats) * 100) : 0;

  return (
    <section aria-label="Supervisor key metrics" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
      <MetricTile
        label="Total Buses"
        value={metrics.totalBuses}
        sub="Registered fleet"
        accent="olive"
        icon={Bus}
      />
      <MetricTile
        label="Active Buses"
        value={metrics.activeBuses}
        sub="Cleared for dispatch"
        accent="success"
        icon={CheckCircle2}
      />
      <MetricTile
        label="Total Students"
        value={metrics.totalStudents}
        sub="Enrolled pass holders"
        accent="neutral"
        icon={Users}
      />
      <MetricTile
        label="Occupied Seats"
        value={metrics.occupiedSeats}
        sub={`${pct}% fleet load`}
        accent={pct >= 80 ? 'gold' : 'olive'}
        icon={Armchair}
      />
      <MetricTile
        label="Available Seats"
        value={metrics.availableSeats}
        sub={`Of ${totalSeats} seats`}
        accent="success"
        icon={Armchair}
      />
      <MetricTile
        label="Delayed Buses"
        value={metrics.delayedBuses}
        sub={metrics.delayedBuses > 0 ? 'Attention required' : 'All on schedule'}
        accent={metrics.delayedBuses > 0 ? 'burgundy' : 'neutral'}
        icon={Clock}
      />
    </section>
  );
}
