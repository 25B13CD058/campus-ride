import React, { useEffect, useState } from 'react';
import { GitBranch } from 'lucide-react';
import { api, formatDateTime } from '../../api/client';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { ErrorBanner, LoadingState, PageHeader, Table } from '../../components/ui/States';
import { OccupancyBar } from '../../components/OccupancyBar';
import { useToast } from '../../components/ui/Toast';

export function StudentSeatAllocation() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();
  const load = () => { setLoading(true); api.get('/api/student/allocations').then(setData).catch((e) => setError(e.message)).finally(() => setLoading(false)); };
  useEffect(load, []);

  const requestAlt = async () => {
    setBusy(true);
    try {
      const res = await api.post('/api/student/allocations/request-alternative');
      if (res.allocated) toast.success(res.message); else toast.info(res.message);
      load();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  return (
    <div className="space-y-6">
      <PageHeader title="Smart Seat Allocation" subtitle="Compatible alternative buses ranked by route, stops, and seat availability" actions={<Button size="sm" loading={busy} onClick={requestAlt}><GitBranch className="w-4 h-4" /> Find &amp; Reserve Alternative Seat</Button>} />
      {data.assignment?.vehicle && <Card><CardHeader title={`Primary Bus: ${data.assignment.vehicle.registration_number}`} /><div className="pt-4"><OccupancyBar occupancy={data.assignment.vehicle.occupancy} /></div></Card>}
      <Card padding="p-0">
        <div className="px-5 py-4 border-b border-[#EAE8E0]"><h3 className="text-[15px] font-semibold">Compatible Alternative Buses</h3></div>
        <Table keyField="vehicle_id" data={data.compatible_alternatives} emptyTitle="No alternative buses available" columns={[
          { key: 'registration_number', header: 'Bus', render: (c) => <div><div className="font-mono font-semibold text-[#344638]">{c.registration_number}</div><div className="text-[11px] text-[#777C75]">{c.route_code}</div></div> },
          { key: 'available_seats', header: 'Seats Free', render: (c) => <span className="font-mono font-semibold">{c.available_seats} / {c.total_seats}</span> },
          { key: 'compatibility_score', header: 'Score', render: (c) => <Badge tone="olive">{c.compatibility_score} pts</Badge> },
          { key: 'match_reasons', header: 'Why Recommended', render: (c) => <div className="flex flex-wrap gap-1">{c.match_reasons.map((r) => <Badge key={r} tone="neutral">{r}</Badge>)}</div> },
        ]} />
      </Card>
      <Card padding="p-0">
        <div className="px-5 py-4 border-b border-[#EAE8E0]"><h3 className="text-[15px] font-semibold">Reservation History</h3></div>
        <Table data={data.reservations} emptyTitle="No seat reservations yet" columns={[
          { key: 'reservation_code', header: 'Code', render: (r) => <span className="font-mono text-[#344638]">{r.reservation_code}</span> },
          { key: 'original_bus', header: 'From', render: (r) => <span className="font-mono text-[12px]">{r.original_bus}</span> },
          { key: 'new_bus', header: 'Reserved Bus', render: (r) => <span className="font-mono font-semibold text-[12px]">{r.new_bus}</span> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'created_at', header: 'Created', render: (r) => <span className="font-mono text-[11.5px]">{formatDateTime(r.created_at)}</span> },
        ]} />
      </Card>
    </div>
  );
}
