import React, { useEffect, useState } from 'react';
import { Phone } from 'lucide-react';
import { api, formatDateTime } from '../../api/client';
import { Card, CardHeader } from '../../components/ui/Card';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { LoadingState, PageHeader } from '../../components/ui/States';
import { LiveFleetMap } from '../../components/LiveFleetMap';
import { OccupancyBar } from '../../components/OccupancyBar';

const FILTERS = [
  ['all', 'All Buses'],
  ['active', 'Active'],
  ['delayed', 'Delayed'],
  ['stopped', 'Unexpected Stops'],
  ['full', 'Full'],
  ['gps_offline', 'GPS Offline / Stale'],
  ['emergency', 'Emergency / Breakdown'],
];

export function SupervisorFleetMap() {
  const [filter, setFilter] = useState('all');
  const [fleet, setFleet] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = (f = filter) => {
    setLoading(true);
    api.get(`/api/supervisor/fleet-map?filter_by=${f}`).then((r) => {
      setFleet(r.items);
      setSelected(r.items[0] || null);
    }).finally(() => setLoading(false));
  };

  useEffect(() => { load(filter); }, [filter]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Live Fleet Map"
        subtitle="Real-time GPS positions, route corridors, occupancy, and freshness status across Aditya University"
      />

      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`px-3 py-1.5 rounded-[6px] text-[12.5px] font-medium border transition-colors ${
              filter === key
                ? 'bg-[#344638] text-[#FFFDF8] border-[#344638]'
                : 'bg-[#FFFDF8] text-[#4C514B] border-[#DEDCD3] hover:border-[#B4B1A5]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? <LoadingState /> : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8">
            <LiveFleetMap fleet={fleet} selectedBusId={selected?.id} onSelectBus={setSelected} height="480px" />
          </div>
          <div className="lg:col-span-4 space-y-4">
            {selected && (
              <Card>
                <CardHeader
                  title={selected.registration_number}
                  subtitle={`${selected.vehicle_code} · ${selected.route_code}`}
                  action={<StatusBadge status={selected.trip?.status || selected.status} />}
                />
                <div className="pt-4 space-y-3 text-[12.5px]">
                  <OccupancyBar occupancy={selected.occupancy} />
                  <dl className="space-y-2 border-t border-[#EAE8E0] pt-3">
                    <div className="flex justify-between"><dt className="text-[#777C75]">Driver</dt><dd className="font-medium">{selected.driver_name}</dd></div>
                    <div className="flex justify-between"><dt className="text-[#777C75]">Contact</dt><dd><a href={`tel:${selected.driver_phone}`} className="font-mono text-[#344638] inline-flex items-center gap-1"><Phone className="w-3 h-3" /> {selected.driver_phone}</a></dd></div>
                    <div className="flex justify-between"><dt className="text-[#777C75]">GPS State</dt><dd><Badge tone={selected.gps_freshness?.is_live ? 'success' : 'warning'}>{selected.gps_freshness?.label}</Badge></dd></div>
                    <div className="flex justify-between"><dt className="text-[#777C75]">Last Update</dt><dd className="font-mono">{formatDateTime(selected.last_location_at)}</dd></div>
                    <div className="flex justify-between"><dt className="text-[#777C75]">Speed</dt><dd className="font-mono">{selected.speed_kmh ?? '—'} km/h</dd></div>
                  </dl>
                </div>
              </Card>
            )}
            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
              {fleet.map((b) => (
                <button
                  key={b.id}
                  onClick={() => setSelected(b)}
                  className={`w-full text-left p-3 rounded-[6px] border ${selected?.id === b.id ? 'bg-[#E5EAE1] border-[#344638]' : 'bg-[#FFFDF8] border-[#DEDCD3]'}`}
                >
                  <div className="flex justify-between items-center">
                    <span className="font-mono text-[12px] font-semibold text-[#344638]">{b.registration_number}</span>
                    <StatusBadge status={b.trip?.status || b.status} />
                  </div>
                  <div className="text-[11.5px] text-[#777C75] mt-1">{b.route_code} · {b.occupancy?.occupied_seats}/{b.occupancy?.total_seats} seats</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
