import React, { useEffect, useState } from 'react';
import { AlertTriangle, Ban, Check, GitBranch, Navigation, Plus, ShieldCheck, Sliders, X } from 'lucide-react';
import { api, formatDateTime } from '../../api/client';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { EmptyState, LoadingState, PageHeader, Table } from '../../components/ui/States';
import { useToast } from '../../components/ui/Toast';

export function SupervisorRecovery() {
  const [plans, setPlans] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [sourceVid, setSourceVid] = useState('');
  const [disruptionType, setDisruptionType] = useState('breakdown');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const load = () => {
    setLoading(true);
    Promise.all([api.get('/api/orchestration/recovery/plans'), api.get('/api/supervisor/vehicles')])
      .then(([p, v]) => {
        setPlans(p);
        setVehicles(v);
        if (!sourceVid && v.length) {
          const broken = v.find((b) => b.status === 'breakdown') || v[0];
          setSourceVid(String(broken.id));
        }
      })
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const generatePlan = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const p = await api.post('/api/orchestration/recovery/plans', {
        source_vehicle_id: Number(sourceVid),
        disruption_type: disruptionType,
      });
      toast.success(`Generated ${p.plan_code}: ${p.summary}`);
      load();
    } catch (err) { toast.error(err.message); }
    finally { setBusy(false); }
  };

  const executePlan = async (id) => {
    setBusy(true);
    try {
      const r = await api.post(`/api/orchestration/recovery/plans/${id}/execute`, {
        approval_note: 'Supervisor approved multi-bus recovery redistribution plan.',
      });
      toast.success(`Executed ${r.plan_code}. Students & drivers notified.`);
      load();
    } catch (err) { toast.error(err.message); }
    finally { setBusy(false); }
  };

  const rejectPlan = async (id) => {
    try {
      await api.post(`/api/orchestration/recovery/plans/${id}/reject`, {
        approval_note: 'Rejected by supervisor — arranging manual dispatch.',
      });
      toast.info('Plan rejected.');
      load();
    } catch (err) { toast.error(err.message); }
  };

  if (loading) return <LoadingState label="Loading Disruption Recovery Engine…" />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Disruption Recovery Engine"
        subtitle="Multi-bus passenger redistribution for breakdowns, driver absence, cancellations, and overcrowding — never exceeds receiving capacity"
      />

      <Card>
        <CardHeader title="Generate Redistribution Plan" subtitle="Evaluates every affected student (onboard + waiting) and distributes safely across compatible buses" />
        <form onSubmit={generatePlan} className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <Select label="Affected Vehicle" value={sourceVid} onChange={(e) => setSourceVid(e.target.value)}>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>{v.registration_number} ({v.route_code} · {v.status})</option>
            ))}
          </Select>
          <Select label="Disruption Type" value={disruptionType} onChange={(e) => setDisruptionType(e.target.value)}>
            <option value="breakdown">Bus Breakdown</option>
            <option value="driver_absence">Driver Absence</option>
            <option value="cancellation">Trip Cancellation</option>
            <option value="overcrowding">Overcrowding Overflow</option>
            <option value="missed_pickup">Missed Pickup Transfer</option>
          </Select>
          <Button type="submit" loading={busy}><GitBranch className="w-4 h-4" /> Compute Redistribution Plan</Button>
        </form>
      </Card>

      {plans.length === 0 ? (
        <EmptyState title="No redistribution plans generated yet" description="Select an affected vehicle above to generate a capacity-verified multi-bus redistribution proposal." />
      ) : plans.map((p) => (
        <Card key={p.id} className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#EAE8E0]">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold text-[#344638]">{p.plan_code}</span>
                <Badge tone="neutral" className="capitalize">{p.disruption_type.replace('_', ' ')}</Badge>
                <StatusBadge status={p.status} />
                {p.shortage_count > 0 && <Badge tone="burgundy">SHORTAGE: {p.shortage_count} seats</Badge>}
              </div>
              <div className="text-[14px] font-medium text-[#252923] mt-1">{p.summary}</div>
              <div className="font-mono text-[11.5px] text-[#777C75] mt-0.5">Source: {p.source_vehicle_reg} · Created {formatDateTime(p.created_at)}</div>
            </div>
            {p.status === 'proposed' && (
              <div className="flex gap-2">
                <Button size="sm" variant="dangerOutline" onClick={() => rejectPlan(p.id)}><X className="w-3.5 h-3.5" /> Reject</Button>
                <Button size="sm" loading={busy} onClick={() => executePlan(p.id)}><Check className="w-3.5 h-3.5" /> Approve &amp; Execute</Button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {p.groups.map((g) => (
              <div key={g.vehicle_id} className="p-3.5 rounded-[6px] bg-[#F6F4EE] border border-[#DEDCD3] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-[#344638] text-[13px]">{g.registration_number}</span>
                  <Badge tone="olive">{g.route_code}</Badge>
                </div>
                <div className="text-[12px] text-[#5C615B]">
                  Moving <strong>{g.students.length}</strong> student(s) · Remaining after: <span className="font-mono font-semibold text-[#376142]">{g.remaining_after_plan}</span> (was {g.initial_available})
                </div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {g.students.map((s) => (
                    <span key={s.student_id} className="px-2 py-0.5 rounded-[4px] bg-[#FFFDF8] border border-[#DEDCD3] text-[11px] font-mono">
                      {s.student_code} ({s.board_state})
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {p.unassigned_students?.length > 0 && (
            <div className="p-3 rounded-[6px] bg-[#FBF3F3] border border-[#DFC0C0] text-[12.5px] text-[#8C3737] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span><strong>Manual Intervention Required:</strong> {p.unassigned_students.length} student(s) could not be fitted without exceeding capacity.</span>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

export function SupervisorSafeRoutes() {
  const [disruptions, setDisruptions] = useState([]);
  const [recs, setRecs] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [weights, setWeights] = useState({});
  const [form, setForm] = useState({ route_id: '', disruption_type: 'congestion', severity: 'high', segment_name: '', description: '', estimated_delay_min: 18, blocks_heavy_buses: false, safety_verified: false });
  const [evalTarget, setEvalTarget] = useState({ vehicle_id: '', disruption_id: '' });
  const toast = useToast();

  const load = () => {
    Promise.all([
      api.get('/api/orchestration/disruptions'),
      api.get('/api/orchestration/safe-routes/recommendations'),
      api.get('/api/routes'),
      api.get('/api/supervisor/vehicles'),
      api.get('/api/orchestration/safe-routes/weights'),
    ]).then(([d, r, rt, v, w]) => {
      setDisruptions(d);
      setRecs(r);
      setRoutes(rt);
      setVehicles(v);
      setWeights(w.weights);
      if (!evalTarget.vehicle_id && v.length) setEvalTarget({ vehicle_id: String(v[0].id), disruption_id: d[0] ? String(d[0].id) : '' });
    });
  };
  useEffect(load, []);

  const reportDisruption = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/orchestration/disruptions', {
        ...form,
        route_id: form.route_id ? Number(form.route_id) : null,
        estimated_delay_min: Number(form.estimated_delay_min),
      });
      toast.success('Road disruption logged.');
      setForm({ route_id: '', disruption_type: 'congestion', severity: 'high', segment_name: '', description: '', estimated_delay_min: 18, blocks_heavy_buses: false, safety_verified: false });
      load();
    } catch (err) { toast.error(err.message); }
  };

  const evaluate = async () => {
    try {
      const r = await api.post('/api/orchestration/safe-routes/evaluate', {
        vehicle_id: Number(evalTarget.vehicle_id),
        disruption_id: Number(evalTarget.disruption_id),
      });
      toast.success(`Issued recommendation ${r.recommendation_code} to driver.`);
      load();
    } catch (err) { toast.error(err.message); }
  };

  const saveWeights = async () => {
    try {
      await api.put('/api/orchestration/safe-routes/weights', { weights });
      toast.success('Adaptive Safe-Route scoring weights updated.');
    } catch (err) { toast.error(err.message); }
  };

  const clearDis = async (id) => {
    await api.patch(`/api/orchestration/disruptions/${id}/clear`);
    toast.success('Disruption cleared.');
    load();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Adaptive Safe-Route Intelligence"
        subtitle="Manage road disruptions, tune weighted route scoring factors, and track driver accept/reject decisions"
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader title="Report Road Disruption" subtitle="Honest source tagging: unverified reports label recommendations as traffic-based" />
          <form onSubmit={reportDisruption} className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Select label="Route" value={form.route_id} onChange={(e) => setForm({ ...form, route_id: e.target.value })}>
                <option value="">All Corridors</option>
                {routes.map((r) => <option key={r.id} value={r.id}>{r.route_code}</option>)}
              </Select>
              <Select label="Type" value={form.disruption_type} onChange={(e) => setForm({ ...form, disruption_type: e.target.value })}>
                <option value="congestion">Heavy Congestion</option>
                <option value="road_closure">Road Closure</option>
                <option value="construction">Construction</option>
                <option value="accident">Accident</option>
                <option value="unsafe_segment">Unsafe Segment</option>
                <option value="vehicle_restriction">Vehicle Restriction</option>
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2"><Input label="Affected Segment" required value={form.segment_name} onChange={(e) => setForm({ ...form, segment_name: e.target.value })} /></div>
              <Input label="Est. Delay (m)" type="number" value={form.estimated_delay_min} onChange={(e) => setForm({ ...form, estimated_delay_min: e.target.value })} />
            </div>
            <Textarea label="Description" required rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <div className="flex flex-wrap gap-4 text-[12.5px]">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={form.blocks_heavy_buses} onChange={(e) => setForm({ ...form, blocks_heavy_buses: e.target.checked })} /> Blocks heavy buses</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={form.safety_verified} onChange={(e) => setForm({ ...form, safety_verified: e.target.checked })} /> Safety verified source</label>
            </div>
            <Button type="submit" size="sm"><Plus className="w-3.5 h-3.5" /> Log Disruption</Button>
          </form>
        </Card>

        <Card>
          <CardHeader title="Configurable Scoring Weights" subtitle="Higher weight prioritises that factor in safe-route selection" action={<Button size="xs" onClick={saveWeights}><Sliders className="w-3 h-3" /> Save Weights</Button>} />
          <div className="mt-4 space-y-2.5 text-[12.5px]">
            {Object.entries(weights).map(([k, v]) => (
              <div key={k} className="grid grid-cols-12 gap-2 items-center">
                <span className="col-span-5 capitalize text-[#252923]">{k.replace('_', ' ')}</span>
                <input
                  type="range"
                  min="0"
                  max="0.5"
                  step="0.01"
                  value={v}
                  onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value) })}
                  className="col-span-5 accent-[#344638]"
                />
                <span className="col-span-2 text-right font-mono">{Math.round(v * 100)}%</span>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-3 border-t border-[#EAE8E0] grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
            <Select label="Vehicle" value={evalTarget.vehicle_id} onChange={(e) => setEvalTarget({ ...evalTarget, vehicle_id: e.target.value })}>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.vehicle_code}</option>)}
            </Select>
            <Select label="Disruption" value={evalTarget.disruption_id} onChange={(e) => setEvalTarget({ ...evalTarget, disruption_id: e.target.value })}>
              {disruptions.filter((d) => d.status === 'active').map((d) => <option key={d.id} value={d.id}>{d.disruption_code}</option>)}
            </Select>
            <Button size="sm" variant="sage" onClick={evaluate}><Navigation className="w-3.5 h-3.5" /> Evaluate</Button>
          </div>
        </Card>
      </div>

      <Card padding="p-0">
        <div className="px-5 py-4 border-b border-[#EAE8E0]"><h3 className="text-[15px] font-semibold">Active &amp; Recent Road Disruptions</h3></div>
        <Table data={disruptions} columns={[
          { key: 'disruption_code', header: 'Code', render: (d) => <span className="font-mono text-[#344638]">{d.disruption_code}</span> },
          { key: 'segment_name', header: 'Segment', render: (d) => <div><div className="font-medium">{d.segment_name}</div><div className="text-[11px] text-[#777C75]">{d.route_code} · {d.disruption_type.replace('_', ' ')}</div></div> },
          { key: 'estimated_delay_min', header: 'Delay', render: (d) => <span className="font-mono">+{d.estimated_delay_min}m</span> },
          { key: 'safety_verified', header: 'Verification', render: (d) => <Badge tone={d.safety_verified ? 'success' : 'gold'}>{d.safety_verified ? 'Safety-Verified' : 'Traffic-Based'}</Badge> },
          { key: 'status', header: 'Status', render: (d) => <StatusBadge status={d.status} /> },
          { key: 'actions', header: '', render: (d) => d.status === 'active' ? <Button size="xs" variant="secondary" onClick={() => clearDis(d.id)}>Clear</Button> : null },
        ]} />
      </Card>

      <Card padding="p-0">
        <div className="px-5 py-4 border-b border-[#EAE8E0]"><h3 className="text-[15px] font-semibold">Route Recommendations &amp; Driver Decisions</h3></div>
        <Table data={recs} columns={[
          { key: 'recommendation_code', header: 'Code', render: (r) => <span className="font-mono text-[#344638]">{r.recommendation_code}</span> },
          { key: 'vehicle_reg', header: 'Bus', render: (r) => <span className="font-mono">{r.vehicle_reg}</span> },
          { key: 'recommended_name', header: 'Suggested Alternative' },
          { key: 'data_label', header: 'Source', render: (r) => <Badge tone={r.data_label === 'safety_verified' ? 'success' : 'gold'}>{r.data_label === 'safety_verified' ? 'Safety-Verified' : 'Traffic-Based'}</Badge> },
          { key: 'time_saved_min', header: 'Saved', render: (r) => <span className="font-mono font-semibold text-[#376142]">−{r.time_saved_min}m</span> },
          { key: 'route_score', header: 'Score', render: (r) => <span className="font-mono">{r.route_score}</span> },
          { key: 'driver_decision', header: 'Driver Decision', render: (r) => <StatusBadge status={r.driver_decision} /> },
        ]} />
      </Card>
    </div>
  );
}
