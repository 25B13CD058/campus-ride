import React, { useEffect, useState } from 'react';
import { api, formatDateTime } from '../../api/client';
import { ErrorBanner, LoadingState, PageHeader } from '../../components/ui/States';
import { Phase1AlertsPanel } from '../../components/phase1/Phase1AlertsPanel';
import { useToast } from '../../components/ui/Toast';
import type { FleetVehicleItem, Phase1AlertItem, RoadDisruptionItem } from '../../types/phase1';

export function SupervisorIncidentsUnified() {
  const [alerts, setAlerts] = useState<Phase1AlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const toast = useToast();

  const load = () => {
    setLoading(true);
    Promise.all([
      api.get('/api/supervisor/incidents'),
      api.get('/api/orchestration/disruptions'),
      api.get('/api/supervisor/vehicles'),
    ])
      .then(([incs, disruptions, vehicles]: [any[], RoadDisruptionItem[], FleetVehicleItem[]]) => {
        const mapped: Phase1AlertItem[] = [];

        disruptions
          .filter((d) => d.status === 'active')
          .forEach((d) => {
            mapped.push({
              id: `dis-${d.id}`,
              rawId: d.id,
              source: 'disruption',
              category: 'congestion',
              severity: (d.severity as Phase1AlertItem['severity']) || 'high',
              title: `${d.segment_name} (+${d.estimated_delay_min} min)`,
              subtitle: `${d.disruption_code} · ${d.route_code} · ${d.description}`,
              status: d.status,
              timestamp: formatDateTime(d.created_at),
            });
          });

        vehicles
          .filter((v) => v.occupancy.occupancy_status === 'full')
          .forEach((v) => {
            mapped.push({
              id: `cap-${v.id}`,
              rawId: v.id,
              source: 'capacity',
              category: 'full_bus',
              severity: 'high',
              title: `Bus Full — ${v.registration_number} (${v.occupancy.occupied_seats}/${v.occupancy.total_seats})`,
              subtitle: `${v.route_code} · Smart Alternative Allocation armed for additional riders.`,
              vehicleReg: v.registration_number,
              status: 'open',
            });
          });

        incs.forEach((i) => {
          const catMap: Record<string, Phase1AlertItem['category']> = {
            unexpected_stop: 'unexpected_stop',
            breakdown: 'breakdown',
            route_deviation: 'route_deviation',
            delay: 'congestion',
            overcrowding: 'full_bus',
          };
          mapped.push({
            id: `inc-${i.id}`,
            rawId: i.id,
            source: 'incident',
            category: catMap[i.category] || 'other',
            severity: (i.severity as Phase1AlertItem['severity']) || 'medium',
            title: i.title,
            subtitle: `${i.incident_code} · ${i.vehicle_reg} · ${i.location_note || i.route_code}`,
            vehicleReg: i.vehicle_reg,
            status: i.status,
            timestamp: formatDateTime(i.created_at),
          });
        });

        setAlerts(mapped);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const acknowledge = async (alert: Phase1AlertItem) => {
    if (!alert.rawId || alert.source !== 'incident') return;
    try {
      await api.patch(`/api/supervisor/incidents/${alert.rawId}`, {
        status: 'acknowledged',
        resolution_notes: 'Acknowledged via Supervisor Incidents Center.',
      });
      toast.success('Incident acknowledged.');
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  if (loading) return <LoadingState label="Aggregating operational incidents and alerts…" />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Incidents"
        subtitle="Unified triage console for congestion, unexpected stops, full buses, route deviations, and breakdowns"
      />
      <Phase1AlertsPanel alerts={alerts} onAcknowledge={acknowledge} />
    </div>
  );
}
