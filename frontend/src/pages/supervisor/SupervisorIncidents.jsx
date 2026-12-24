import React, { useEffect, useState } from 'react';
import { Bell, Send, Wrench } from 'lucide-react';
import { api, formatDateTime } from '../../api/client';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { LoadingState, PageHeader, Table } from '../../components/ui/States';
import { useToast } from '../../components/ui/Toast';

function IncidentCategoryPage({ title, subtitle, category }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  const load = () => {
    setLoading(true);
    api.get(`/api/supervisor/incidents?category=${category}`).then(setItems).finally(() => setLoading(false));
  };
  useEffect(load, [category]);

  const act = async (id, status) => {
    try {
      await api.patch(`/api/supervisor/incidents/${id}`, { status, resolution_notes: `Supervisor marked as ${status}.` });
      toast.success(`Incident updated to ${status}.`);
      load();
    } catch (e) { toast.error(e.message); }
  };

  if (loading) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title={title} subtitle={subtitle} />
      <Table
        data={items}
        emptyTitle="No active alerts in this category"
        columns={[
          { key: 'incident_code', header: 'Code', render: (i) => <span className="font-mono text-[#344638]">{i.incident_code}</span> },
          { key: 'vehicle_reg', header: 'Bus', render: (i) => <span className="font-mono font-semibold">{i.vehicle_reg}</span> },
          { key: 'title', header: 'Alert Details', render: (i) => <div><div className="font-medium">{i.title}</div><div className="text-[11.5px] text-[#777C75]">{i.location_note}</div></div> },
          { key: 'metric_value', header: 'Metric', render: (i) => <span className="font-mono">{i.metric_value ? (category === 'route_deviation' ? `${Math.round(i.metric_value)}m` : `${i.metric_value} min`) : '—'}</span> },
          { key: 'status', header: 'Status', render: (i) => <StatusBadge status={i.status} /> },
          {
            key: 'actions', header: 'Actions',
            render: (i) => i.status !== 'resolved' ? (
              <div className="flex gap-1.5">
                <Button size="xs" variant="secondary" onClick={() => act(i.id, 'acknowledged')}>Acknowledge</Button>
                <Button size="xs" variant="sage" onClick={() => act(i.id, 'resolved')}>Resolve</Button>
              </div>
            ) : <span className="text-[11.5px] text-[#477653]">Resolved</span>,
          },
        ]}
      />
    </div>
  );
}

export function SupervisorUnexpectedStops() {
  return <IncidentCategoryPage title="Unexpected Stop Detection" subtitle="Stationary buses held beyond threshold outside approved Aditya University stop geofences" category="unexpected_stop" />;
}

export function SupervisorDeviations() {
  return <IncidentCategoryPage title="Route Deviation Monitoring" subtitle="GPS excursions exceeding configured corridor tolerance" category="route_deviation" />;
}

export function SupervisorBreakdowns() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalInc, setModalInc] = useState(null);
  const [repData, setRepData] = useState(null);
  const [selectedVid, setSelectedVid] = useState('');
  const [reason, setReason] = useState('Approved standby replacement vehicle dispatch.');
  const toast = useToast();

  const load = () => {
    setLoading(true);
    api.get('/api/supervisor/incidents?category=breakdown').then(setItems).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const openReplace = async (inc) => {
    setModalInc(inc);
    const data = await api.get(`/api/supervisor/breakdowns/${inc.id}/replacements`);
    setRepData(data);
    if (data.candidates.length > 0) setSelectedVid(String(data.candidates[0].vehicle_id));
  };

  const confirmReplace = async () => {
    try {
      const r = await api.post(`/api/supervisor/breakdowns/${modalInc.id}/replace`, {
        replacement_vehicle_id: Number(selectedVid),
        reason,
        notify_students: true,
      });
      toast.success(`Dispatched ${r.replacement_vehicle} — reassigned ${r.reassigned_count} student(s) and sent alerts.`);
      setModalInc(null);
      load();
    } catch (e) { toast.error(e.message); }
  };

  if (loading) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="Breakdown Management & Replacement" subtitle="Approve compatible replacement buses, reassign affected students, and notify drivers" />
      <Table
        data={items}
        emptyTitle="No breakdown incidents"
        columns={[
          { key: 'incident_code', header: 'ID', render: (i) => <span className="font-mono text-[#773F45] font-semibold">{i.incident_code}</span> },
          { key: 'vehicle_reg', header: 'Broken Bus', render: (i) => <span className="font-mono font-semibold">{i.vehicle_reg}</span> },
          { key: 'title', header: 'Issue', render: (i) => <div><div className="font-medium">{i.title}</div><div className="text-[11.5px] text-[#777C75]">{i.subtype || 'mechanical'} · {i.location_note}</div></div> },
          { key: 'replacement_reg', header: 'Replacement', render: (i) => i.replacement_reg ? <span className="font-mono text-[#477653] font-semibold">{i.replacement_reg}</span> : <span className="text-[#9A9E98]">Pending</span> },
          { key: 'status', header: 'Status', render: (i) => <StatusBadge status={i.status} /> },
          {
            key: 'actions', header: '',
            render: (i) => i.status !== 'resolved' ? (
              <Button size="xs" variant="danger" onClick={() => openReplace(i)}><Wrench className="w-3 h-3" /> Assign Replacement</Button>
            ) : null,
          },
        ]}
      />

      <Modal
        open={Boolean(modalInc)}
        onClose={() => setModalInc(null)}
        title={`Replace Broken-Down Bus ${modalInc?.vehicle_reg}`}
        subtitle={`${repData?.affected_students ?? 0} allocated student(s) will be reassigned and notified`}
        footer={<><Button variant="secondary" size="sm" onClick={() => setModalInc(null)}>Cancel</Button><Button size="sm" onClick={confirmReplace}>Approve &amp; Dispatch Replacement</Button></>}
      >
        <div className="space-y-4">
          <Select label="Recommended Replacement Bus" value={selectedVid} onChange={(e) => setSelectedVid(e.target.value)}>
            {(repData?.candidates || []).map((c) => (
              <option key={c.vehicle_id} value={c.vehicle_id}>
                {c.registration_number} ({c.route_code}) — {c.available_seats} free seats · Score {c.compatibility_score}
              </option>
            ))}
          </Select>
          <Textarea label="Dispatch Reason & Student Notice" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </Modal>
    </div>
  );
}

export function SupervisorEmergencies() {
  const [items, setItems] = useState([]);
  const toast = useToast();
  const load = () => api.get('/api/supervisor/emergencies').then(setItems);
  useEffect(load, []);

  const act = async (id, status) => {
    await api.patch(`/api/supervisor/emergencies/${id}`, { status, response_note: `Supervisor marked ${status}.` });
    toast.success(`Alert marked ${status}.`);
    load();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Emergency Alerts Console" subtitle="Critical SOS alerts from Aditya University students and drivers" />
      <Table
        data={items}
        emptyTitle="No emergency alerts recorded"
        columns={[
          { key: 'alert_code', header: 'Code', render: (e) => <span className="font-mono font-semibold text-[#773F45]">{e.alert_code}</span> },
          { key: 'alert_type', header: 'Type', render: (e) => <Badge tone="burgundy">{e.alert_type.toUpperCase()}</Badge> },
          { key: 'triggered_by', header: 'From', render: (e) => <div>{e.triggered_by}<div className="text-[11px] capitalize text-[#777C75]">{e.triggered_by_role}</div></div> },
          { key: 'message', header: 'Message' },
          { key: 'status', header: 'Status', render: (e) => <StatusBadge status={e.status} /> },
          {
            key: 'actions', header: '',
            render: (e) => e.status !== 'resolved' ? (
              <div className="flex gap-1.5">
                <Button size="xs" variant="secondary" onClick={() => act(e.id, 'acknowledged')}>Ack</Button>
                <Button size="xs" variant="sage" onClick={() => act(e.id, 'resolved')}>Resolve</Button>
              </div>
            ) : null,
          },
        ]}
      />
    </div>
  );
}

export function SupervisorComms() {
  const [vehicles, setVehicles] = useState([]);
  const [form, setForm] = useState({ vehicle_id: '', title: '', message: '', priority: 'warning' });
  const toast = useToast();
  useEffect(() => { api.get('/api/supervisor/vehicles').then((v) => { setVehicles(v); if (v.length) setForm((f) => ({ ...f, vehicle_id: String(v[0].id) })); }); }, []);

  const send = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/supervisor/driver-message', { ...form, vehicle_id: Number(form.vehicle_id) });
      toast.success('Instruction dispatched to driver.');
      setForm({ ...form, title: '', message: '' });
    } catch (err) { toast.error(err.message); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Driver Communication" subtitle="Send direct operational instructions to assigned drivers (no remote vehicle controls)" />
      <Card>
        <form onSubmit={send} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select label="Target Vehicle / Driver" value={form.vehicle_id} onChange={(e) => setForm({ ...form, vehicle_id: e.target.value })}>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.registration_number} — {v.driver_name}</option>)}
            </Select>
            <Select label="Priority" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              <option value="informational">Informational</option><option value="warning">Warning</option><option value="critical">Critical</option>
            </Select>
          </div>
          <Input label="Subject" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g., Confirm safe halt location" />
          <Textarea label="Instruction" required rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
          <Button type="submit" size="sm"><Send className="w-3.5 h-3.5" /> Send Instruction</Button>
        </form>
      </Card>
    </div>
  );
}

export function SupervisorNotifications() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ title: '', message: '', audience_role: 'all', priority: 'informational', category: 'announcement' });
  const toast = useToast();
  const load = () => api.get('/api/supervisor/notifications').then(setItems);
  useEffect(load, []);

  const send = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/supervisor/notifications', form);
      toast.success('Notification published.');
      setForm({ title: '', message: '', audience_role: 'all', priority: 'informational', category: 'announcement' });
      load();
    } catch (err) { toast.error(err.message); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Notifications Broadcast" subtitle="Send Informational, Warning, or Critical notices" />
      <Card>
        <form onSubmit={send} className="space-y-4">
          <Input label="Title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Select label="Audience" value={form.audience_role} onChange={(e) => setForm({ ...form, audience_role: e.target.value })}><option value="all">All</option><option value="student">Students</option><option value="driver">Drivers</option><option value="management">Management</option></Select>
            <Select label="Priority" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}><option value="informational">Informational</option><option value="warning">Warning</option><option value="critical">Critical</option></Select>
          </div>
          <Textarea label="Message" required rows={2} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
          <Button type="submit" size="sm"><Bell className="w-3.5 h-3.5" /> Broadcast Notice</Button>
        </form>
      </Card>
      <div className="space-y-2.5">
        {items.map((n) => (
          <Card key={n.id}>
            <div className="flex flex-wrap justify-between gap-2">
              <div className="font-semibold text-[13.5px]">{n.title}</div>
              <div className="flex gap-1.5"><Badge tone="neutral">{n.audience_role}</Badge><StatusBadge status={n.priority} /></div>
            </div>
            <p className="text-[12.5px] text-[#5C615B] mt-1">{n.message}</p>
            <div className="font-mono text-[11px] text-[#777C75] mt-1">{formatDateTime(n.created_at)}</div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function SupervisorReports() {
  const [reports, setReports] = useState(null);
  const [audit, setAudit] = useState([]);
  useEffect(() => {
    Promise.all([api.get('/api/supervisor/reports'), api.get('/api/supervisor/audit-log')]).then(([r, a]) => { setReports(r); setAudit(a); });
  }, []);
  if (!reports) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="Operational Reports & Audit Log" subtitle="Aditya University route summaries, lost property tracker, and immutable supervisor action log" />
      <Card padding="p-0">
        <div className="px-5 py-4 border-b border-[#EAE8E0]"><h3 className="text-[15px] font-semibold">Route Occupancy Summary</h3></div>
        <Table keyField="route_code" data={reports.routes} columns={[
          { key: 'route_code', header: 'Route', render: (r) => <span className="font-mono font-semibold text-[#344638]">{r.route_code}</span> },
          { key: 'name', header: 'Corridor' },
          { key: 'vehicle_reg', header: 'Vehicle', render: (r) => <span className="font-mono">{r.vehicle_reg}</span> },
          { key: 'occupancy', header: 'Occupancy', render: (r) => <OccupancyBar occupancy={r.occupancy} compact /> },
        ]} />
      </Card>
      <Card padding="p-0">
        <div className="px-5 py-4 border-b border-[#EAE8E0]"><h3 className="text-[15px] font-semibold">Lost Property Reports</h3></div>
        <Table keyField="report_code" data={reports.lost_property} columns={[
          { key: 'report_code', header: 'Code', render: (l) => <span className="font-mono text-[#344638]">{l.report_code}</span> },
          { key: 'item_name', header: 'Item' },
          { key: 'student_name', header: 'Student' },
          { key: 'vehicle_reg', header: 'Bus', render: (l) => <span className="font-mono">{l.vehicle_reg}</span> },
          { key: 'status', header: 'Status', render: (l) => <StatusBadge status={l.status} /> },
        ]} />
      </Card>
      <Card padding="p-0">
        <div className="px-5 py-4 border-b border-[#EAE8E0]"><h3 className="text-[15px] font-semibold">Supervisor Action Audit Trail</h3></div>
        <Table data={audit} columns={[
          { key: 'action_type', header: 'Action', render: (a) => <span className="font-mono text-[12px] text-[#344638]">{a.action_type}</span> },
          { key: 'summary', header: 'Summary' },
          { key: 'reason', header: 'Reason', render: (a) => <span className="text-[12px] text-[#777C75]">{a.reason || '—'}</span> },
          { key: 'created_at', header: 'Timestamp', render: (a) => <span className="font-mono text-[11.5px]">{formatDateTime(a.created_at)}</span> },
        ]} />
      </Card>
    </div>
  );
}
