import React, { useEffect, useState } from 'react';
import { Bell, Check, ShieldAlert } from 'lucide-react';
import { api, formatCurrency, formatDate, formatDateTime, formatTime } from '../../api/client';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { LoadingState, PageHeader, Table } from '../../components/ui/States';
import { useToast } from '../../components/ui/Toast';

export function StudentAttendance() {
  const [data, setData] = useState(null);
  useEffect(() => { api.get('/api/student/attendance').then(setData); }, []);
  if (!data) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="Attendance & QR Scan Audit" subtitle="Verified boarding and exit logs linked to your opaque university QR ID" />
      <Card padding="p-0">
        <div className="px-5 py-4 border-b border-[#EAE8E0]"><h3 className="text-[15px] font-semibold">Recent QR Boarding Scans</h3></div>
        <Table data={data.qr_scans} emptyTitle="No QR scans recorded today" columns={[
          { key: 'method', header: 'Method', render: (b) => <Badge tone={b.is_verified ? 'success' : 'warning'}>{b.method}</Badge> },
          { key: 'boarding_stop', header: 'Boarded At', render: (b) => <div>{b.boarding_stop}<div className="font-mono text-[11px] text-[#777C75]">{formatDateTime(b.boarded_at)}</div></div> },
          { key: 'exit_stop', header: 'Exited At', render: (b) => b.exit_stop ? <div>{b.exit_stop}<div className="font-mono text-[11px] text-[#777C75]">{formatDateTime(b.exited_at)}</div></div> : <span className="text-[#9A9E98]">Active</span> },
          { key: 'status', header: 'Status', render: (b) => <StatusBadge status={b.status} /> },
        ]} />
      </Card>
      <Card padding="p-0">
        <div className="px-5 py-4 border-b border-[#EAE8E0]"><h3 className="text-[15px] font-semibold">Daily Attendance History</h3></div>
        <Table data={data.records} columns={[
          { key: 'date', header: 'Date', render: (r) => <span className="font-mono">{formatDate(r.date)}</span> },
          { key: 'boarding_stop', header: 'Pickup' },
          { key: 'boarding_time', header: 'In / Out', render: (r) => <span className="font-mono">{formatTime(r.boarding_time)} / {formatTime(r.exit_time)}</span> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
        ]} />
      </Card>
    </div>
  );
}

export function StudentNotifications() {
  const [items, setItems] = useState([]);
  const toast = useToast();
  useEffect(() => { api.get('/api/student/notifications').then(setItems); }, []);
  const read = async (id) => {
    await api.post(`/api/notifications/${id}/read`);
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    toast.success('Marked as read.');
  };
  return (
    <div className="space-y-6">
      <PageHeader title="Notifications" subtitle="Arrivals, delays, seat reassignments, and university safety advisories" />
      <div className="space-y-3">
        {items.map((n) => (
          <Card key={n.id} className={!n.is_read ? 'border-l-4 border-l-[#344638]' : 'opacity-80'}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex gap-3">
                <Bell className="w-4 h-4 text-[#344638] shrink-0 mt-1" />
                <div>
                  <div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-[14px]">{n.title}</span><StatusBadge status={n.priority} /></div>
                  <p className="text-[13px] text-[#5C615B] mt-1">{n.message}</p>
                  <div className="font-mono text-[11px] text-[#777C75] mt-1">{formatDateTime(n.created_at)}</div>
                </div>
              </div>
              {!n.is_read && <Button size="xs" variant="secondary" onClick={() => read(n.id)}><Check className="w-3 h-3" /> Read</Button>}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function StudentReportProblem() {
  const [reports, setReports] = useState(null);
  const [incForm, setIncForm] = useState({ category: 'safety', severity: 'medium', title: '', description: '', is_confidential: false });
  const [lostForm, setLostForm] = useState({ item_name: '', description: '' });
  const toast = useToast();
  const load = () => api.get('/api/student/reports').then(setReports);
  useEffect(load, []);

  const submitInc = async (e) => {
    e.preventDefault();
    try { const r = await api.post('/api/student/report-problem', incForm); toast.success(`Report ${r.incident_code} submitted.`); setIncForm({ category: 'safety', severity: 'medium', title: '', description: '', is_confidential: false }); load(); }
    catch (err) { toast.error(err.message); }
  };
  const submitLost = async (e) => {
    e.preventDefault();
    try { const r = await api.post('/api/student/lost-property', lostForm); toast.success(`Lost item ${r.report_code} logged.`); setLostForm({ item_name: '', description: '' }); load(); }
    catch (err) { toast.error(err.message); }
  };
  if (!reports) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="Report a Problem & Lost Property" subtitle="Confidential safety complaints, unsafe driving reports, or lost belongings" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader title="Safety / Service Complaint" />
          <form onSubmit={submitInc} className="mt-4 space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <Select label="Category" value={incForm.category} onChange={(e) => setIncForm({ ...incForm, category: e.target.value })}><option value="safety">Safety</option><option value="conduct">Harassment / Conduct</option><option value="delay">Delay</option><option value="overcrowding">Overcrowding</option></Select>
              <Select label="Severity" value={incForm.severity} onChange={(e) => setIncForm({ ...incForm, severity: e.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></Select>
            </div>
            <Input label="Subject" required value={incForm.title} onChange={(e) => setIncForm({ ...incForm, title: e.target.value })} />
            <Textarea label="Details" required rows={3} value={incForm.description} onChange={(e) => setIncForm({ ...incForm, description: e.target.value })} />
            <label className="flex items-center gap-2 text-[12.5px]"><input type="checkbox" checked={incForm.is_confidential} onChange={(e) => setIncForm({ ...incForm, is_confidential: e.target.checked })} /> Submit confidentially</label>
            <Button type="submit" size="sm">Submit Report</Button>
          </form>
        </Card>
        <Card>
          <CardHeader title="Lost Property Report" />
          <form onSubmit={submitLost} className="mt-4 space-y-3.5">
            <Input label="Item Name" required value={lostForm.item_name} onChange={(e) => setLostForm({ ...lostForm, item_name: e.target.value })} />
            <Textarea label="Description" required rows={3} value={lostForm.description} onChange={(e) => setLostForm({ ...lostForm, description: e.target.value })} />
            <Button type="submit" size="sm" variant="secondary">Log Lost Item</Button>
          </form>
          {reports.lost_property.length > 0 && (
            <div className="mt-4 pt-3 border-t border-[#EAE8E0] space-y-2 text-[12.5px]">
              {reports.lost_property.map((lp) => (<div key={lp.id} className="flex justify-between"><span><span className="font-mono text-[#344638]">{lp.report_code}</span> · {lp.item_name}</span><StatusBadge status={lp.status} /></div>))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export function StudentEmergency() {
  const [reports, setReports] = useState(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ alert_type: 'sos', message: '', location_note: '' });
  const toast = useToast();
  const load = () => api.get('/api/student/reports').then(setReports);
  useEffect(load, []);
  const sendSOS = async () => {
    try { const r = await api.post('/api/student/emergency', { alert_type: form.alert_type, message: form.message || 'Student SOS alert.', location_note: form.location_note }); toast.success(`SOS ${r.alert_code} transmitted.`); setOpen(false); load(); }
    catch (e) { toast.error(e.message); }
  };
  if (!reports) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="Emergency Help" subtitle="Direct alert dispatch to Aditya University Bus Supervisor Control Desk" />
      <div className="bg-[#773F45] text-[#FFFDF8] rounded-[8px] p-6 border border-[#623338] flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-3.5 max-w-xl">
          <ShieldAlert className="w-8 h-8 shrink-0" />
          <div>
            <h2 className="font-serif text-[22px] font-semibold">Emergency SOS Dispatch</h2>
            <p className="text-[13px] text-[#F1E1E3] mt-1">Control Desk: <strong className="font-mono">{reports.supervisor_contact.phone}</strong> · Security: <strong className="font-mono">{reports.supervisor_contact.emergency_phone}</strong></p>
          </div>
        </div>
        <Button variant="secondary" size="lg" className="text-[#773F45] font-semibold" onClick={() => setOpen(true)}>Trigger SOS Alert</Button>
      </div>
      <Table data={reports.emergencies} emptyTitle="No emergency alerts" columns={[
        { key: 'alert_code', header: 'Code', render: (e) => <span className="font-mono text-[#773F45] font-semibold">{e.alert_code}</span> },
        { key: 'alert_type', header: 'Type', render: (e) => <span className="uppercase font-mono text-[12px]">{e.alert_type}</span> },
        { key: 'message', header: 'Message' },
        { key: 'status', header: 'Status', render: (e) => <StatusBadge status={e.status} /> },
      ]} />
      <Modal open={open} onClose={() => setOpen(false)} title="Confirm Emergency SOS" footer={<><Button variant="secondary" size="sm" onClick={() => setOpen(false)}>Cancel</Button><Button variant="danger" size="sm" onClick={sendSOS}>Transmit SOS</Button></>}>
        <div className="space-y-3">
          <Select label="Type" value={form.alert_type} onChange={(e) => setForm({ ...form, alert_type: e.target.value })}><option value="sos">SOS</option><option value="medical">Medical</option><option value="accident">Accident</option><option value="security">Security</option></Select>
          <Input label="Location Note" value={form.location_note} onChange={(e) => setForm({ ...form, location_note: e.target.value })} />
          <Textarea label="Message" rows={2} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
        </div>
      </Modal>
    </div>
  );
}

export function StudentProfile() {
  const [p, setP] = useState(null);
  const [form, setForm] = useState({});
  const toast = useToast();
  useEffect(() => { api.get('/api/student/profile').then((r) => { setP(r); setForm({ full_name: r.full_name, phone: r.phone || '', guardian_name: r.guardian_name || '', guardian_phone: r.guardian_phone || '', address: r.address || '' }); }); }, []);
  const save = async (e) => { e.preventDefault(); try { await api.put('/api/student/profile', form); toast.success('Profile updated.'); } catch (err) { toast.error(err.message); } };
  if (!p) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="Student Profile" subtitle="Contact details and Aditya University transport pass" />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <form onSubmit={save} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input label="Full Name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
              <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <Input label="Guardian" value={form.guardian_name} onChange={(e) => setForm({ ...form, guardian_name: e.target.value })} />
              <Input label="Guardian Phone" value={form.guardian_phone} onChange={(e) => setForm({ ...form, guardian_phone: e.target.value })} />
            </div>
            <Input label="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <Button type="submit" size="sm">Save Profile</Button>
          </form>
        </Card>
        <Card>
          <dl className="space-y-2.5 text-[13px]">
            <div className="flex justify-between pb-2 border-b border-[#F0EEE6]"><dt className="text-[#777C75]">Student ID</dt><dd className="font-mono font-semibold">{p.student_code}</dd></div>
            <div className="flex justify-between pb-2 border-b border-[#F0EEE6]"><dt className="text-[#777C75]">QR Token</dt><dd className="font-mono text-[11px] text-[#344638]">{p.qr_token}</dd></div>
            <div className="flex justify-between pb-2 border-b border-[#F0EEE6]"><dt className="text-[#777C75]">Fee</dt><dd className="font-mono">{formatCurrency(p.annual_fee)}</dd></div>
            <div className="flex justify-between"><dt className="text-[#777C75]">Pass</dt><dd><StatusBadge status={p.pass_status} /></dd></div>
          </dl>
        </Card>
      </div>
    </div>
  );
}
