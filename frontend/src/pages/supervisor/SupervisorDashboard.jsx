import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bus, Navigation, Radio, Wrench } from 'lucide-react';
import { api, formatDateTime } from '../../api/client';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { DemoDataNote, ErrorBanner, LoadingState, PageHeader } from '../../components/ui/States';
import { OccupancyBar } from '../../components/OccupancyBar';
import { SupervisorMetricsGrid } from '../../components/phase1/SupervisorMetricsGrid';
import { FleetOverviewTable } from '../../components/phase1/FleetOverviewTable';
import { Phase1AlertsPanel } from '../../components/phase1/Phase1AlertsPanel';
import { FleetMapSection } from '../../components/phase1/FleetMapSection';
import { useToast } from '../../components/ui/Toast';

export function SupervisorDashboard() {
  const [data, setData] = useState(null);
  const [studentCount, setStudentCount] = useState(0);
  const [disruptions, setDisruptions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const toast = useToast();

  const load = () => {
    setLoading(true);
    Promise.all([
      api.get('/api/supervisor/command-dashboard'),
      api.get('/api/supervisor/students'),
      api.get('/api/orchestration/disruptions'),
    ])
      .then(([dash, students, dis]) => {
        setData(dash);
        setStudentCount(Array.isArray(students) ? students.length : 0);
        setDisruptions(Array.isArray(dis) ? dis : []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    let ws;
    try {
      ws = new WebSocket(`${proto}://${window.location.host}/ws/fleet`);
      ws.onmessage = () => load();
    } catch { /* ignore if ws unavailable */ }
    return () => { if (ws) ws.close(); };
  }, []);

  const phase1Metrics = useMemo(() => {
    if (!data?.fleet) {
      return { totalBuses: 0, activeBuses: 0, totalStudents: 0, occupiedSeats: 0, availableSeats: 0, delayedBuses: 0 };
    }
    const fleet = data.fleet;
    return {
      totalBuses: fleet.length,
      activeBuses: fleet.filter((v) => v.status === 'active').length,
      totalStudents: studentCount,
      occupiedSeats: fleet.reduce((sum, v) => sum + (v.occupancy?.occupied_seats || 0), 0),
      availableSeats: fleet.reduce((sum, v) => sum + (v.occupancy?.available_seats || 0), 0),
      delayedBuses: fleet.filter((v) => v.trip?.status === 'delayed').length,
    };
  }, [data, studentCount]);

  const phase1Alerts = useMemo(() => {
    if (!data) return [];
    const list = [];

    disruptions
      .filter((d) => d.status === 'active')
      .forEach((d) => {
        list.push({
          id: `dis-${d.id}`,
          rawId: d.id,
          source: 'disruption',
          category: 'congestion',
          severity: d.severity || 'high',
          title: `${d.segment_name} (+${d.estimated_delay_min} min)`,
          subtitle: `${d.disruption_code} · ${d.route_code} · ${d.description}`,
          status: d.status,
          timestamp: formatDateTime(d.created_at),
        });
      });

    (data.fleet || [])
      .filter((v) => v.occupancy?.occupancy_status === 'full')
      .forEach((v) => {
        list.push({
          id: `cap-${v.id}`,
          rawId: v.id,
          source: 'capacity',
          category: 'full_bus',
          severity: 'high',
          title: `Full Bus — ${v.registration_number} (${v.occupancy.occupied_seats}/${v.occupancy.total_seats})`,
          subtitle: `${v.route_code} · Smart Alternative Allocation ready for overflow riders.`,
          vehicleReg: v.registration_number,
          status: 'open',
        });
      });

    (data.recent_incidents || []).forEach((i) => {
      const catMap = {
        unexpected_stop: 'unexpected_stop',
        breakdown: 'breakdown',
        route_deviation: 'route_deviation',
        delay: 'congestion',
        overcrowding: 'full_bus',
      };
      list.push({
        id: `inc-${i.id}`,
        rawId: i.id,
        source: 'incident',
        category: catMap[i.category] || 'other',
        severity: i.severity || 'medium',
        title: i.title,
        subtitle: `${i.incident_code} · ${i.vehicle_reg} · ${i.route_code}`,
        vehicleReg: i.vehicle_reg,
        status: i.status,
        timestamp: formatDateTime(i.created_at),
      });
    });

    return list;
  }, [data, disruptions]);

  const handleAcknowledge = async (alert) => {
    try {
      await api.patch(`/api/supervisor/incidents/${alert.rawId}`, {
        status: 'acknowledged',
        resolution_notes: 'Acknowledged from Supervisor Dashboard.',
      });
      toast.success('Incident acknowledged.');
      load();
    } catch (e) {
      toast.error(e.message);
    }
  };

  if (loading) return <LoadingState label="Connecting to Bus Supervisor Central Control…" />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  const { kpis, fleet, recent_actions } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bus Supervisor Dashboard"
        subtitle="ADITYA UNIVERSITY · CampusRide Fleet Monitoring, Capacity Control & Incident Response"
        badge={<DemoDataNote text="Simulated demonstration dataset — not live hardware GPS" />}
        actions={
          <>
            <Link to="/supervisor/safe-routes"><Button variant="sage" size="sm"><Navigation className="w-4 h-4" /> Safe-Route Engine</Button></Link>
            <Link to="/supervisor/recovery"><Button variant="secondary" size="sm"><Bus className="w-4 h-4" /> Recovery Planner</Button></Link>
            <Link to="/supervisor/map"><Button variant="secondary" size="sm"><Radio className="w-4 h-4" /> Full Fleet Map</Button></Link>
            <Link to="/supervisor/breakdowns"><Button variant="danger" size="sm"><Wrench className="w-4 h-4" /> Breakdowns</Button></Link>
          </>
        }
      />

      {/* Exact Phase 1 6-card Supervisor KPI grid */}
      <SupervisorMetricsGrid metrics={phase1Metrics} />

      {/* 4 Connected Intelligence Engines strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { name: 'Smart Capacity Engine', meta: `${kpis.full_buses} full · QR + live seats`, to: '/supervisor/occupancy' },
          { name: 'Fleet Intelligence Engine', meta: `${kpis.travelling} travelling · ${kpis.unexpected_stops} stop alert`, to: '/supervisor/map' },
          { name: 'Disruption Recovery Engine', meta: 'Multi-bus redistribution planner', to: '/supervisor/recovery' },
          { name: 'Adaptive Safe-Route Engine', meta: 'Weighted scoring & safety gate', to: '/supervisor/safe-routes' },
        ].map((eng) => (
          <Link
            key={eng.name}
            to={eng.to}
            className="p-3 rounded-[6px] bg-[#E5EAE1]/75 border border-[#CBD5C5] hover:border-[#344638] transition-colors flex items-center justify-between gap-2"
          >
            <div>
              <div className="text-[12px] font-semibold text-[#344638]">{eng.name}</div>
              <div className="text-[11px] text-[#5C615B] mt-0.5">{eng.meta}</div>
            </div>
            <span className="w-2 h-2 rounded-full bg-[#477653] shrink-0" title="Operational" />
          </Link>
        ))}
      </div>

      {/* Fleet Overview Table (Phase 1 reusable TypeScript component) */}
      <FleetOverviewTable
        fleet={fleet}
        selectedVehicleId={selected?.id}
        onSelectVehicle={setSelected}
      />

      {/* Leaflet Fleet Map Section + Selected Bus Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <FleetMapSection
            fleet={fleet}
            selectedBusId={selected?.id}
            onSelectBus={setSelected}
            height="380px"
          />
        </div>
        <Card>
          <CardHeader
            title={selected ? selected.registration_number : 'Vehicle Inspector'}
            subtitle={selected ? `${selected.route_code} · ${selected.driver_name}` : 'Select any row or map marker'}
            action={selected && <StatusBadge status={selected.trip?.status || selected.status} />}
          />
          {selected ? (
            <div className="pt-4 space-y-4 text-[13px]">
              <OccupancyBar occupancy={selected.occupancy} />
              <dl className="space-y-2 border-t border-[#EAE8E0] pt-3">
                <div className="flex justify-between"><dt className="text-[#777C75]">GPS Status</dt><dd><Badge tone={selected.gps_freshness?.is_live ? 'success' : 'warning'}>{selected.gps_freshness?.label}</Badge></dd></div>
                <div className="flex justify-between"><dt className="text-[#777C75]">Speed</dt><dd className="font-mono">{selected.speed_kmh ?? '—'} km/h</dd></div>
                <div className="flex justify-between"><dt className="text-[#777C75]">Last Stop</dt><dd>{selected.trip?.current_stop_name || '—'}</dd></div>
                <div className="flex justify-between"><dt className="text-[#777C75]">Driver Phone</dt><dd className="font-mono text-[#344638]">{selected.driver_phone || '—'}</dd></div>
              </dl>
            </div>
          ) : (
            <div className="py-12 text-center text-[13px] text-[#777C75]">
              Click any bus in the Fleet Overview table or on the Leaflet map to inspect occupancy, route progress, and telemetry freshness.
            </div>
          )}
        </Card>
      </div>

      {/* Phase 1 Operational Alerts Panel + Audit Trail */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Phase1AlertsPanel alerts={phase1Alerts} onAcknowledge={handleAcknowledge} />

        <Card>
          <CardHeader title="Supervisor Audit Trail" subtitle="Recent recorded control actions" action={<Link to="/supervisor/reports" className="text-[12px] text-[#344638] hover:underline font-medium">Full Log</Link>} />
          <div className="divide-y divide-[#EAE8E0] mt-2">
            {recent_actions.map((a) => (
              <div key={a.id} className="py-2.5">
                <div className="text-[13px] font-medium text-[#252923]">{a.summary}</div>
                {a.reason && <div className="text-[12px] text-[#5C615B] mt-0.5">{a.reason}</div>}
                <div className="font-mono text-[11px] text-[#777C75] mt-0.5">{a.action_type} · {formatDateTime(a.created_at)}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
