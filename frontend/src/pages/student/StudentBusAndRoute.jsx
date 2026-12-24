import React, { useEffect, useState } from 'react';
import { Phone } from 'lucide-react';
import { api } from '../../api/client';
import { Card, CardHeader } from '../../components/ui/Card';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '../../components/ui/States';
import { RouteMap } from '../../components/RouteMap';
import { OccupancyBar } from '../../components/OccupancyBar';

export function StudentMyBus() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/api/student/dashboard').then(setData).catch((e) => setError(e.message)).finally(() => setLoading(false)); }, []);
  if (loading) return <LoadingState />;
  if (error) return <ErrorBanner message={error} />;
  const a = data?.assignment;
  if (!a?.vehicle) return <EmptyState title="No bus assigned" description="Contact the Bus Supervisor desk." />;
  const v = a.vehicle;
  const fresh = v.gps_freshness;
  return (
    <div className="space-y-6">
      <PageHeader title={`Bus ${v.registration_number}`} subtitle={`${a.route.route_code} · ${a.route.name}`} badge={<StatusBadge status={a.trip?.status || v.status} />} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          <RouteMap stops={a.route.stops} gpsAvailable={Boolean(fresh?.is_live)} busLocation={v.last_latitude ? { latitude: v.last_latitude, longitude: v.last_longitude } : null} routeLabel={`${a.route.route_code} · ${fresh?.label || 'GPS offline'}`} height="360px" />
          <Card><CardHeader title="Live Seat Availability" /><div className="pt-4"><OccupancyBar occupancy={v.occupancy} /></div></Card>
        </div>
        <div className="space-y-5">
          <Card>
            <CardHeader title="Driver & Supervisor" />
            <div className="mt-4 space-y-3 text-[13px]">
              <div className="p-3 rounded-[6px] bg-[#F6F4EE] border border-[#EAE8E0]">
                <div className="text-[11px] uppercase font-semibold text-[#777C75]">Driver</div>
                <div className="font-semibold mt-0.5">{a.driver?.name || '—'}</div>
                <a href={`tel:${a.driver?.phone}`} className="font-mono text-[#344638] inline-flex items-center gap-1 mt-1"><Phone className="w-3.5 h-3.5" /> {a.driver?.phone}</a>
              </div>
              <div className="p-3 rounded-[6px] bg-[#FAF8F2] border border-[#EAE8E0]">
                <div className="text-[11px] uppercase font-semibold text-[#777C75]">Bus Supervisor</div>
                <div className="font-semibold mt-0.5">{data.supervisor_contact.name}</div>
                <a href={`tel:${data.supervisor_contact.phone}`} className="font-mono text-[#344638] inline-flex items-center gap-1 mt-1"><Phone className="w-3.5 h-3.5" /> {data.supervisor_contact.phone}</a>
              </div>
            </div>
          </Card>
          <Card>
            <dl className="space-y-2.5 text-[13px]">
              <div className="flex justify-between pb-2 border-b border-[#F0EEE6]"><dt className="text-[#777C75]">GPS State</dt><dd><Badge tone={fresh?.is_live ? 'success' : 'warning'}>{fresh?.gps_state?.toUpperCase()}</Badge></dd></div>
              <div className="flex justify-between pb-2 border-b border-[#F0EEE6]"><dt className="text-[#777C75]">Est. Arrival</dt><dd className="font-mono font-semibold">{a.eta_minutes ? `${a.eta_minutes} min` : 'Unavailable'}</dd></div>
              <div className="flex justify-between"><dt className="text-[#777C75]">Delay</dt><dd className="font-mono">{a.trip?.delay_minutes ?? 0} min</dd></div>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}

export function StudentMyRoute() {
  const [routes, setRoutes] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => { api.get('/api/routes').then((res) => { setRoutes(res); setSelected(res[0] || null); }).finally(() => setLoading(false)); }, []);
  if (loading) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="University Routes & Stops" subtitle="Approved Aditya University corridors and geofenced stops" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-2">
          {routes.map((r) => (
            <button key={r.id} onClick={() => setSelected(r)} className={`w-full text-left p-3.5 rounded-[8px] border ${selected?.id === r.id ? 'bg-[#E5EAE1] border-[#344638]' : 'bg-[#FFFDF8] border-[#DEDCD3]'}`}>
              <div className="flex justify-between items-center"><span className="font-mono text-[12px] font-semibold text-[#344638]">{r.route_code}</span><Badge tone="neutral">{r.corridor_zone}</Badge></div>
              <div className="text-[13px] font-semibold mt-1">{r.name}</div>
              <div className="font-mono text-[11px] text-[#777C75] mt-1">{r.stops.length} stops · {r.distance_km} km</div>
            </button>
          ))}
        </div>
        <div className="lg:col-span-8 space-y-5">
          {selected && (
            <>
              <RouteMap stops={selected.stops} gpsAvailable={Boolean(selected.vehicle?.gps_freshness?.is_live)} routeLabel={selected.route_code} height="320px" />
              <Card>
                <CardHeader title={`${selected.route_code} Stop Sequence`} />
                <table className="w-full text-left text-[13px] mt-3">
                  <thead><tr className="bg-[#F6F4EE] border-b border-[#DEDCD3] text-[11px] uppercase text-[#5C615B]"><th className="py-2 px-3">#</th><th className="py-2 px-3">Stop</th><th className="py-2 px-3">Morning</th><th className="py-2 px-3">Evening</th><th className="py-2 px-3">Geofence</th></tr></thead>
                  <tbody className="divide-y divide-[#EAE8E0]">
                    {selected.stops.map((s) => (<tr key={s.id}><td className="py-2.5 px-3 font-mono">{s.sequence_order}</td><td className="py-2.5 px-3 font-medium">{s.name}</td><td className="py-2.5 px-3 font-mono">{s.morning_time}</td><td className="py-2.5 px-3 font-mono">{s.evening_time}</td><td className="py-2.5 px-3 font-mono text-[#777C75]">{s.geofence_radius_m}m</td></tr>))}
                  </tbody>
                </table>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
