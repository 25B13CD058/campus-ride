import React, { useEffect, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { api, formatDateTime } from '../../api/client';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { LoadingState, PageHeader, Table } from '../../components/ui/States';
import { OccupancyBar } from '../../components/OccupancyBar';
import { RouteMap } from '../../components/RouteMap';
import { useToast } from '../../components/ui/Toast';

export function SupervisorBuses() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ vehicle_code: '', registration_number: '', model: 'Tata Starbus 50S', total_seats: 50, fuel_type: 'Diesel', status: 'active' });
  const toast = useToast();

  const load = () => { setLoading(true); api.get('/api/supervisor/vehicles').then(setItems).finally(() => setLoading(false)); };
  useEffect(load, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/supervisor/vehicles', { ...form, total_seats: Number(form.total_seats) });
      toast.success('Vehicle added.');
      setOpen(false);
      load();
    } catch (err) { toast.error(err.message); }
  };

  if (loading) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="All Buses" subtitle="Aditya University fleet registry, live GPS status, and occupancy" actions={<Button size="sm" onClick={() => setOpen(true)}><Plus className="w-4 h-4" /> Register Vehicle</Button>} />
      <Table
        data={items}
        columns={[
          { key: 'vehicle_code', header: 'Code', render: (b) => <span className="font-mono font-semibold text-[#344638]">{b.vehicle_code}</span> },
          { key: 'registration_number', header: 'Registration', render: (b) => <span className="font-mono font-medium">{b.registration_number}</span> },
          { key: 'route_code', header: 'Route', render: (b) => <span className="font-mono">{b.route_code}</span> },
          { key: 'driver_name', header: 'Driver' },
          { key: 'occupancy', header: 'Occupancy', render: (b) => <OccupancyBar occupancy={b.occupancy} compact /> },
          { key: 'gps_freshness', header: 'GPS', render: (b) => <Badge tone={b.gps_freshness?.is_live ? 'success' : 'warning'}>{b.gps_freshness?.gps_state}</Badge> },
          { key: 'status', header: 'Status', render: (b) => <StatusBadge status={b.status} /> },
        ]}
      />
      <Modal open={open} onClose={() => setOpen(false)} title="Register Fleet Vehicle">
        <form onSubmit={create} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Vehicle Code" required placeholder="AU-BUS-08" value={form.vehicle_code} onChange={(e) => setForm({ ...form, vehicle_code: e.target.value })} />
            <Input label="Registration" required placeholder="AP 39 XY 1122" value={form.registration_number} onChange={(e) => setForm({ ...form, registration_number: e.target.value })} />
            <Input label="Model" required value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
            <Input label="Total Seats" type="number" min="10" max="90" value={form.total_seats} onChange={(e) => setForm({ ...form, total_seats: e.target.value })} />
            <Select label="Fuel" value={form.fuel_type} onChange={(e) => setForm({ ...form, fuel_type: e.target.value })}><option value="Diesel">Diesel</option><option value="CNG">CNG</option><option value="Electric">Electric</option></Select>
            <Select label="Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="active">Active</option><option value="reserve">Reserve</option><option value="maintenance">Maintenance</option></Select>
          </div>
          <Button type="submit" size="sm">Add Bus</Button>
        </form>
      </Modal>
    </div>
  );
}

export function SupervisorOccupancy() {
  const [items, setItems] = useState([]);
  useEffect(() => { api.get('/api/supervisor/vehicles').then(setItems); }, []);
  return (
    <div className="space-y-6">
      <PageHeader title="Real-Time Seat Occupancy" subtitle="Live occupied, reserved, and available seat indicators across every vehicle" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {items.map((v) => (
          <Card key={v.id}>
            <CardHeader title={v.registration_number} subtitle={`${v.vehicle_code} · ${v.route_code} · ${v.driver_name}`} action={<StatusBadge status={v.occupancy?.occupancy_status} />} />
            <div className="pt-4"><OccupancyBar occupancy={v.occupancy} /></div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function SupervisorTrips() {
  const [items, setItems] = useState([]);
  useEffect(() => { api.get('/api/supervisor/active-trips').then(setItems); }, []);
  return (
    <div className="space-y-6">
      <PageHeader title="Active & Recent Trips" subtitle="Corridor dispatches, GPS sharing flags, and end-of-trip reconciliation" />
      <Table
        data={items}
        columns={[
          { key: 'trip_code', header: 'Trip', render: (t) => <span className="font-mono text-[#344638]">{t.trip_code}</span> },
          { key: 'vehicle_reg', header: 'Bus', render: (t) => <span className="font-mono">{t.vehicle_reg}</span> },
          { key: 'route_code', header: 'Route', render: (t) => <span className="font-mono">{t.route_code}</span> },
          { key: 'driver_name', header: 'Driver' },
          { key: 'current_stop', header: 'Last Stop' },
          { key: 'delay_minutes', header: 'Delay', render: (t) => <span className="font-mono">{t.delay_minutes}m</span> },
          { key: 'gps_sharing_active', header: 'GPS', render: (t) => <Badge tone={t.gps_sharing_active ? 'success' : 'warning'}>{t.gps_sharing_active ? 'Active' : 'Offline'}</Badge> },
          { key: 'status', header: 'Status', render: (t) => <StatusBadge status={t.status} /> },
        ]}
      />
    </div>
  );
}

export function SupervisorRoutes() {
  const [routes, setRoutes] = useState([]);
  const [sel, setSel] = useState(null);
  useEffect(() => { api.get('/api/routes').then((r) => { setRoutes(r); setSel(r[0]); }); }, []);
  return (
    <div className="space-y-6">
      <PageHeader title="Route Monitoring" subtitle="Geofenced corridors, stop tolerances, and assigned fleet vehicles" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-2">
          {routes.map((r) => (
            <button key={r.id} onClick={() => setSel(r)} className={`w-full text-left p-3.5 rounded-[8px] border ${sel?.id === r.id ? 'bg-[#E5EAE1] border-[#344638]' : 'bg-[#FFFDF8] border-[#DEDCD3]'}`}>
              <div className="font-mono text-[12px] font-semibold text-[#344638]">{r.route_code} · {r.vehicle?.registration_number || 'Unassigned'}</div>
              <div className="text-[13px] font-medium mt-0.5">{r.name}</div>
              <div className="text-[11px] font-mono text-[#777C75] mt-1">Tolerance: {r.corridor_tolerance_m}m · {r.stops.length} stops</div>
            </button>
          ))}
        </div>
        <div className="lg:col-span-8">
          {sel && <RouteMap stops={sel.stops} gpsAvailable={Boolean(sel.vehicle?.gps_freshness?.is_live)} busLocation={sel.vehicle?.last_latitude ? { latitude: sel.vehicle.last_latitude, longitude: sel.vehicle.last_longitude } : null} routeLabel={sel.route_code} height="420px" />}
        </div>
      </div>
    </div>
  );
}

export function SupervisorAllocations() {
  const [items, setItems] = useState([]);
  const toast = useToast();
  const load = () => api.get('/api/supervisor/reservations').then(setItems);
  useEffect(load, []);

  const decide = async (id, decision) => {
    try {
      await api.post(`/api/supervisor/reservations/${id}/review`, { decision, reason: `Supervisor ${decision}d smart allocation.` });
      toast.success(`Reservation ${decision}d.`);
      load();
    } catch (e) { toast.error(e.message); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Smart Bus Allocation & Reservations" subtitle="Approve, reject, or review automatic alternative bus recommendations" />
      <Table
        data={items}
        emptyTitle="No pending alternative reservations"
        emptyDescription="Scan a student pass on a full bus (AP 39 CD 5678, 50/50) to see an automatic recommendation appear here."
        columns={[
          { key: 'reservation_code', header: 'Code', render: (r) => <span className="font-mono font-semibold text-[#344638]">{r.reservation_code}</span> },
          { key: 'student_name', header: 'Student', render: (r) => <div><div className="font-medium">{r.student_name}</div><div className="font-mono text-[11px] text-[#777C75]">{r.student_code}</div></div> },
          { key: 'original_vehicle', header: 'Full Bus', render: (r) => <span className="font-mono text-[12px]">{r.original_vehicle}</span> },
          { key: 'recommended_vehicle', header: 'Recommended', render: (r) => <span className="font-mono font-semibold text-[#344638] text-[12px]">{r.recommended_vehicle}</span> },
          { key: 'compatibility_score', header: 'Score', render: (r) => <Badge tone="olive">{r.compatibility_score}</Badge> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'actions', header: 'Action',
            render: (r) => ['reserved', 'pending_supervisor'].includes(r.status) ? (
              <div className="flex gap-1.5">
                <Button size="xs" variant="sage" onClick={() => decide(r.id, 'approve')}><Check className="w-3 h-3" /> Approve</Button>
                <Button size="xs" variant="dangerOutline" onClick={() => decide(r.id, 'reject')}><X className="w-3 h-3" /> Reject</Button>
              </div>
            ) : <span className="text-[11.5px] text-[#777C75]">{r.review_note || '—'}</span>,
          },
        ]}
      />
    </div>
  );
}

export function SupervisorBoarding() {
  const [boardings, setBoardings] = useState([]);
  const [students, setStudents] = useState([]);
  const [trips, setTrips] = useState([]);
  const [form, setForm] = useState({ student_id: '', trip_id: '', mode: 'board', reason: '' });
  const toast = useToast();

  const load = () => {
    Promise.all([api.get('/api/supervisor/boardings'), api.get('/api/supervisor/students'), api.get('/api/supervisor/active-trips')])
      .then(([b, s, t]) => { setBoardings(b); setStudents(s); setTrips(t); });
  };
  useEffect(load, []);

  const manual = async (e) => {
    e.preventDefault();
    try {
      const r = await api.post('/api/supervisor/manual-boarding', { student_id: Number(form.student_id), trip_id: Number(form.trip_id), mode: form.mode, reason: form.reason });
      toast.success(r.message || 'Manual boarding recorded.');
      setForm({ student_id: '', trip_id: '', mode: 'board', reason: '' });
      load();
    } catch (err) { toast.error(err.message); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Student Boarding & Manual Fallback" subtitle="Live QR scan audit plus supervisor-approved manual boarding when scanning fails" />
      <Card>
        <CardHeader title="Manual Supervisor-Approved Boarding" subtitle="Recorded with mandatory justification in the audit log" />
        <form onSubmit={manual} className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <Select label="Student" required value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })}>
            <option value="">Select…</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.student_code} — {s.full_name}</option>)}
          </Select>
          <Select label="Trip" required value={form.trip_id} onChange={(e) => setForm({ ...form, trip_id: e.target.value })}>
            <option value="">Select…</option>
            {trips.map((t) => <option key={t.id} value={t.id}>{t.trip_code} ({t.vehicle_reg})</option>)}
          </Select>
          <Input label="Reason" required placeholder="Damaged QR card / fallback" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          <Button type="submit" size="md">Approve Boarding</Button>
        </form>
      </Card>
      <Table
        data={boardings}
        emptyTitle="No live scans recorded yet"
        columns={[
          { key: 'student_code', header: 'Student', render: (b) => <div><div className="font-medium">{b.student_name}</div><div className="font-mono text-[11px] text-[#777C75]">{b.student_code}</div></div> },
          { key: 'trip_code', header: 'Trip', render: (b) => <span className="font-mono text-[12px]">{b.trip_code}</span> },
          { key: 'method', header: 'Method', render: (b) => <Badge tone={b.is_verified ? 'success' : 'warning'}>{b.method}</Badge> },
          { key: 'boarding_stop', header: 'Boarded' },
          { key: 'boarded_at', header: 'Time', render: (b) => <span className="font-mono text-[11.5px]">{formatDateTime(b.boarded_at)}</span> },
          { key: 'status', header: 'Status', render: (b) => <StatusBadge status={b.status} /> },
        ]}
      />
    </div>
  );
}
