import React, { useEffect, useState } from 'react';
import { Sliders } from 'lucide-react';
import { api } from '../../api/client';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { ErrorBanner, LoadingState, PageHeader } from '../../components/ui/States';
import { useToast } from '../../components/ui/Toast';

export function SupervisorSettings() {
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();

  useEffect(() => {
    api
      .get('/api/orchestration/safe-routes/weights')
      .then((res) => setWeights(res.weights || {}))
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const saveWeights = async () => {
    setSaving(true);
    try {
      await api.put('/api/orchestration/safe-routes/weights', { weights });
      toast.success('Adaptive Safe-Route scoring weights saved.');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Loading supervisor settings…" />;
  if (error) return <ErrorBanner message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Configure Aditya University CampusRide orchestration thresholds and telemetry policy"
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader
            title="Adaptive Safe-Route Scoring Weights"
            subtitle="Changes affect future route score evaluations immediately"
            action={
              <Button size="xs" loading={saving} onClick={saveWeights}>
                <Sliders className="w-3 h-3" /> Save Weights
              </Button>
            }
          />
          <div className="mt-4 space-y-3 text-[13px]">
            {Object.entries(weights).map(([k, v]) => (
              <div key={k} className="grid grid-cols-12 gap-2 items-center">
                <span className="col-span-5 capitalize text-[#252923]">{k.replace(/_/g, ' ')}</span>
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
        </Card>

        <Card>
          <CardHeader title="Operational Thresholds & Data Policy" subtitle="Reference policy enforced on the backend" />
          <dl className="mt-4 space-y-2.5 text-[13px]">
            {[
              ['Institution', 'ADITYA UNIVERSITY'],
              ['Nearly Full Threshold', '80% occupied or reserved'],
              ['Stop Geofence Radius', '150 meters'],
              ['Unexpected Stop Alert', '5+ min outside approved stop'],
              ['Route Corridor Tolerance', '350 meters'],
              ['GPS Freshness Cutoff', '120 seconds (marks stale)'],
              ['Demo Coordinates Policy', 'Explicitly labelled simulated — not live GPS'],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-2 pb-2 border-b border-[#F0EEE6] last:border-0">
                <dt className="text-[#777C75]">{k}</dt>
                <dd className="font-mono text-[12px] text-[#252923] text-right">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </div>
  );
}
