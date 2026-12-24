import React, { useEffect, useState } from 'react';
import { Play, ShieldAlert, Square } from 'lucide-react';
import { api } from '../../api/client';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { ErrorBanner, LoadingState, PageHeader, Table } from '../../components/ui/States';
import { RouteMap } from '../../components/RouteMap';
import { OccupancyBar } from '../../components/OccupancyBar';
import { useToast } from '../../components/ui/Toast';

export function DriverMyBus() {
  const [d, setD] = useState(null);
  useEffect(() => { api.get('/api/driver/dashboard').then(setD); }, []);
  if (!d) return <LoadingState />;
  const v = d.vehicle;
  return (
    <div className="space-y-6">
      <PageHeader title={`My Bus — ${v?.registration_number || 'None'}`} subtitle={v?.model} badge={v && <StatusBadge status={v.status} />} />
      <Card><div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-[13px]">
        <div className="p-3 bg-[#F6F4EE] rounded-[6px] border border-[#EAE8E0]"><div className="text-[11px] uppercase text-[#777C75]">Code</div><div className="font-mono font-semibold mt-1">{v?.vehicle_code}</div></div>
        <div className="p-3 bg-[#F6F4EE] rounded-[6px] border border-[#EAE8E0]"><div className="text-[11px] uppercase text-[#777C75]">Seats</div><div className="font-mono font-semibold mt-1">{v?.total_seats}</div></div>
        <div className="p-3 bg-[#F6F4EE] rounded-[6px] border border-[#EAE8E0]"><div className="text-[11px] uppercase text-[#777C75]">GPS</div><div className="mt-1"><Badge tone={v?.gps_freshness?.is_live ? 'success' : 'warning'}>{v?.gps_freshness?.gps_state?.toUpperCase()}</Badge></div></div>
        <div className="p-3 bg-[#F6F4EE] rounded-[6px] border border-[#EAE8E0]"><div className="text-[11px] uppercase text-[#777C75]">Speed</div><div className="font-mono font-semibold mt-1">{v?.last_speed_kmh ?? '—'} km/h</div></div>
      </div></Card>
    </div>
  );
}

export function DriverMyRoute() {
  const [d, setD] = useState(null);
  useEffect(() => { api.get('/api/driver/dashboard').then(setD); }, []);
  if (!d) return <LoadingState />;
  if (!d.route) return <ErrorBanner message="No route assigned." />;
  return (
    <div className="space-y-6">
      <PageHeader title={`${d.route.route_code} — ${d.route.name}`} subtitle={`${d.route.distance_km} km · Tolerance ${d.route.corridor_tolerance_m}m`} />
      <RouteMap stops={d.route.stops} gpsAvailable={Boolean(d.vehicle?.gps_freshness?.is_live)} busLocation={d.vehicle?.last_latitude ? { latitude: d.vehicle.last_latitude, longitude: d.vehicle.last_longitude } : null} routeLabel={d.route.route_code} height="360px" />
    </div>
  );
}

export function DriverOccupancy() {
  const [d, setD] = useState(null);
  useEffect(() => { api.get('/api/driver/dashboard').then(setD); }, []);
  if (!d) return <LoadingState />;
  return <div className="space-y-6"><PageHeader title="Passenger Occupancy" subtitle={d.vehicle?.registration_number} /><Card><OccupancyBar occupancy={d.occupancy} /></Card></div>;
}

export function DriverTrips() {
  const [d, setD] = useState(null);
  const toast = useToast();
  const load = () => api.get('/api/driver/dashboard').then(setD);
  useEffect(load, []);
  if (!d) return <LoadingState />;
  const start = async (dir) => { try { const r = await api.post('/api/driver/trips/start', { direction: dir }); toast.success(`Started ${r.trip_code}`); load(); } catch (e) { toast.error(e.message); } };
  const end = async () => { try { const r = await api.patch(`/api/driver/trips/${d.active_trip.id}`, { status: 'completed' }); toast.success(r.reconciliation?.note || 'Trip completed'); load(); } catch (e) { toast.error(e.message); } };
  return (
    <div className="space-y-6">
      <PageHeader title="Trip Management" subtitle="Start/end service with automatic boarding reconciliation" />
      <Card>
        {d.active_trip ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div><div className="font-mono font-semibold text-[#344638]">{d.active_trip.trip_code}</div><div className="text-[14px] mt-1">Status: <StatusBadge status={d.active_trip.status} /></div></div>
            <Button variant="danger" size="sm" onClick={end}><Square className="w-3.5 h-3.5" /> End &amp; Reconcile</Button>
          </div>
        ) : (
          <div className="flex gap-2"><Button size="sm" onClick={() => start('morning')}><Play className="w-3.5 h-3.5" /> Start Morning</Button><Button size="sm" variant="secondary" onClick={() => start('evening')}><Play className="w-3.5 h-3.5" /> Start Evening</Button></div>
        )}
      </Card>
    </div>
  );
}

export function DriverStudents() {
  const [data, setData] = useState(null);
  useEffect(() => { api.get('/api/driver/students').then(setData); }, []);
  if (!data) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="Student List" subtitle={data.vehicle_reg} />
      <Table keyField="student_id" data={data.students} columns={[
        { key: 'student_code', header: 'ID', render: (s) => <span className="font-mono text-[#344638]">{s.student_code}</span> },
        { key: 'full_name', header: 'Student' },
        { key: 'pickup_stop', header: 'Pickup' },
        { key: 'seat_label', header: 'Seat', render: (s) => <span className="font-mono">{s.seat_label || '—'}</span> },
        { key: 'boarding_status', header: 'Status', render: (s) => <StatusBadge status={s.boarding_status} /> },
      ]} />
    </div>
  );
}

export function DriverBreakdown() {
  const [form, setForm] = useState({ subtype: 'mechanical', title: '', description: '', location_note: '' });
  const toast = useToast();
  const submit = async (e) => {
    e.preventDefault();
    try { const r = await api.post('/api/driver/incidents', { category: 'breakdown', severity: 'critical', ...form }); toast.success(`Breakdown ${r.incident_code} reported.`); setForm({ subtype: 'mechanical', title: '', description: '', location_note: '' }); }
    catch (err) { toast.error(err.message); }
  };
  return (
    <div className="space-y-6">
      <PageHeader title="Report Breakdown" subtitle="Requests replacement bus dispatch from Bus Supervisor" />
      <Card><form onSubmit={submit} className="space-y-4">
        <Select label="Type" value={form.subtype} onChange={(e) => setForm({ ...form, subtype: e.target.value })}><option value="mechanical">Mechanical</option><option value="tyre">Tyre</option><option value="engine">Engine</option><option value="fuel">Fuel</option><option value="battery">Battery</option><option value="accident">Accident</option><option value="road_obstruction">Road Obstruction</option></Select>
        <Input label="Summary" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <Input label="Location" value={form.location_note} onChange={(e) => setForm({ ...form, location_note: e.target.value })} />
        <Textarea label="Description" required rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <Button type="submit" variant="danger">Report Breakdown</Button>
      </form></Card>
    </div>
  );
}

export function DriverDelay() {
  const [form, setForm] = useState({ title: '', description: '', location_note: '' });
  const toast = useToast();
  const submit = async (e) => {
    e.preventDefault();
    try { const r = await api.post('/api/driver/incidents', { category: 'delay', severity: 'medium', ...form }); toast.success(`Delay ${r.incident_code} reported.`); setForm({ title: '', description: '', location_note: '' }); }
    catch (err) { toast.error(err.message); }
  };
  return (
    <div className="space-y-6">
      <PageHeader title="Report Delay" subtitle="Notifies supervisor & students" />
      <Card><form onSubmit={submit} className="space-y-4">
        <Input label="Summary" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <Input label="Location" value={form.location_note} onChange={(e) => setForm({ ...form, location_note: e.target.value })} />
        <Textarea label="Details" required rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <Button type="submit">Send Delay Alert</Button>
      </form></Card>
    </div>
  );
}

export function DriverEmergency() {
  const [msg, setMsg] = useState('');
  const toast = useToast();
  const trigger = async () => { try { const r = await api.post('/api/driver/emergency', { alert_type: 'sos', message: msg || 'Driver emergency alert.' }); toast.success(`SOS ${r.alert_code} sent.`); setMsg(''); } catch (e) { toast.error(e.message); } };
  return (
    <div className="space-y-6">
      <PageHeader title="Driver Emergency" subtitle="Critical alert to Bus Supervisor Control Desk" />
      <Card className="bg-[#773F45] text-[#FFFDF8] border-[#623338]">
        <div className="flex items-start gap-3"><ShieldAlert className="w-7 h-7 shrink-0" /><div className="space-y-3 flex-1"><h2 className="font-serif text-[22px] font-semibold">Trigger Emergency Dispatch</h2><Textarea rows={2} value={msg} onChange={(e) => setMsg(e.target.value)} className="text-[#252923]" /><Button variant="secondary" className="text-[#773F45] font-semibold" onClick={trigger}>Send Critical Alert</Button></div></div>
      </Card>
    </div>
  );
}

export function DriverProfile() {
  const [p, setP] = useState(null);
  useEffect(() => { api.get('/api/driver/profile').then(setP); }, []);
  if (!p) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="Driver Profile" subtitle="Operator license & vehicle assignment" />
      <Card><dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13.5px]">
        {[['Name', p.full_name], ['Code', p.employee_code], ['License', p.license_number], ['Expiry', p.license_expiry], ['Vehicle', p.assigned_vehicle], ['Shift', p.shift]].map(([k, v]) => (
          <div key={k} className="p-3 bg-[#F6F4EE] rounded-[6px] border border-[#EAE8E0]"><dt className="text-[11px] uppercase text-[#777C75]">{k}</dt><dd className="font-mono font-semibold mt-0.5">{v || '—'}</dd></div>
        ))}
      </dl></Card>
    </div>
  );
}
