import React, { useMemo, useState } from 'react';
import { AlertOctagon, AlertTriangle, Check, TrafficCone, Users, Wrench } from 'lucide-react';
import type { Phase1AlertItem } from '../../types/phase1';

export interface Phase1AlertsPanelProps {
  alerts: Phase1AlertItem[];
  onAcknowledge?: (alert: Phase1AlertItem) => void;
}

type CategoryFilter = 'all' | 'congestion' | 'unexpected_stop' | 'full_bus' | 'breakdown';

const CATEGORY_META: Record<
  Phase1AlertItem['category'],
  { label: string; icon: React.ComponentType<{ className?: string }>; tone: string }
> = {
  congestion: { label: 'Congestion', icon: TrafficCone, tone: 'text-[#8F6B24] bg-[#F7EFE0] border-[#E4D1A9]' },
  unexpected_stop: { label: 'Unexpected Stop', icon: AlertOctagon, tone: 'text-[#773F45] bg-[#F5ECEE] border-[#DEC6C9]' },
  full_bus: { label: 'Full Bus', icon: Users, tone: 'text-[#7F6836] bg-[#F4EFE1] border-[#DFD2B0]' },
  breakdown: { label: 'Breakdown', icon: Wrench, tone: 'text-[#FFFDF8] bg-[#773F45] border-[#773F45]' },
  route_deviation: { label: 'Route Deviation', icon: AlertTriangle, tone: 'text-[#8C3737] bg-[#F7E8E8] border-[#E2C2C2]' },
  other: { label: 'Advisory', icon: AlertTriangle, tone: 'text-[#4C514B] bg-[#F0EEE6] border-[#DEDCD3]' },
};

export function Phase1AlertsPanel({ alerts, onAcknowledge }: Phase1AlertsPanelProps) {
  const [filter, setFilter] = useState<CategoryFilter>('all');

  const counts = useMemo(() => {
    const c = { all: alerts.length, congestion: 0, unexpected_stop: 0, full_bus: 0, breakdown: 0 };
    alerts.forEach((a) => {
      if (a.category in c) c[a.category as keyof typeof c] += 1;
    });
    return c;
  }, [alerts]);

  const visible = useMemo(
    () => (filter === 'all' ? alerts : alerts.filter((a) => a.category === filter)),
    [alerts, filter]
  );

  const tabs: Array<[CategoryFilter, string]> = [
    ['all', `All (${counts.all})`],
    ['congestion', `Congestion (${counts.congestion})`],
    ['unexpected_stop', `Unexpected Stops (${counts.unexpected_stop})`],
    ['full_bus', `Full Buses (${counts.full_bus})`],
    ['breakdown', `Breakdowns (${counts.breakdown})`],
  ];

  return (
    <section className="bg-[#FFFDF8] border border-[#DEDCD3] rounded-[8px] shadow-[0_1px_2px_rgba(37,41,35,0.04)] overflow-hidden">
      <div className="px-5 py-4 border-b border-[#EAE8E0] space-y-3">
        <div>
          <h3 className="text-[15px] font-semibold text-[#252923]">Operational Alerts Center</h3>
          <p className="text-[12px] text-[#777C75] mt-0.5">
            Active congestion, unexpected stops, full buses, and breakdown notices
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-2.5 py-1 rounded-[5px] text-[11.5px] font-medium border transition-colors ${
                filter === key
                  ? 'bg-[#344638] text-[#FFFDF8] border-[#344638]'
                  : 'bg-[#F6F4EE] text-[#4C514B] border-[#DEDCD3] hover:border-[#B4B1A5]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="divide-y divide-[#EAE8E0] max-h-[380px] overflow-y-auto">
        {visible.length === 0 ? (
          <div className="px-5 py-8 text-center text-[13px] text-[#777C75]">
            No alerts in this category.
          </div>
        ) : (
          visible.map((alert) => {
            const meta = CATEGORY_META[alert.category] || CATEGORY_META.other;
            const Icon = meta.icon;
            const isAck = alert.status === 'acknowledged' || alert.status === 'resolved';

            return (
              <div key={alert.id} className="px-5 py-3.5 flex items-start justify-between gap-3 hover:bg-[#FAF8F2]">
                <div className="flex items-start gap-3 min-w-0">
                  <div className={`w-8 h-8 rounded-[6px] border flex items-center justify-center shrink-0 mt-0.5 ${meta.tone}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-semibold text-[#252923]">{alert.title}</span>
                      <span className={`px-1.5 py-0.5 rounded-[4px] text-[10.5px] font-medium border ${meta.tone}`}>
                        {meta.label}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#5C615B] mt-0.5">{alert.subtitle}</p>
                    {alert.timestamp && (
                      <div className="font-mono text-[11px] text-[#9A9E98] mt-1">{alert.timestamp}</div>
                    )}
                  </div>
                </div>

                {onAcknowledge && alert.source === 'incident' && !isAck && (
                  <button
                    type="button"
                    onClick={() => onAcknowledge(alert)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] text-[11.5px] font-medium bg-[#FFFDF8] border border-[#DEDCD3] text-[#344638] hover:bg-[#E5EAE1] shrink-0"
                  >
                    <Check className="w-3 h-3" /> Acknowledge
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
