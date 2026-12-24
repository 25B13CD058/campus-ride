import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { AlertTriangle, Ban, Check, Clock, Navigation, ShieldCheck, X } from 'lucide-react';
import { api, formatDateTime } from '../../api/client';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { EmptyState, LoadingState, PageHeader } from '../../components/ui/States';
import { useToast } from '../../components/ui/Toast';

function SafeRouteMap({ candidates = [], recommendedCoords = [] }) {
  const ref = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    if (!ref.current) return;
    if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
    const map = L.map(ref.current, { center: [17.055, 82.14], zoom: 11, scrollWheelZoom: false });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap', maxZoom: 18, className: 'grayscale-[30%]' }).addTo(map);

    const boundsPts = [];
    candidates.forEach((c, idx) => {
      if (!c.coords || c.coords.length < 2) return;
      const isRec = JSON.stringify(c.coords) === JSON.stringify(recommendedCoords);
      const color = c.excluded ? '#A34747' : isRec ? '#344638' : idx === 0 ? '#B58A3B' : '#777C75';
      const weight = isRec ? 4.5 : 2.5;
      const dashArray = c.excluded ? '4,6' : isRec ? null : '6,5';
      L.polyline(c.coords, { color, weight, dashArray, opacity: isRec ? 0.95 : 0.72 }).addTo(map).bindTooltip(`${c.name} (${c.eta_min}m)`);
      c.coords.forEach((pt) => boundsPts.push(pt));
    });
    if (boundsPts.length > 0) map.fitBounds(L.latLngBounds(boundsPts), { padding: [36, 36] });
    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; };
  }, [JSON.stringify(candidates)]);

  return (
    <div className="border border-[#DEDCD3] rounded-[8px] overflow-hidden bg-[#FFFDF8]">
      <div className="px-4 py-2 bg-[#FAF8F2] border-b border-[#EAE8E0] flex flex-wrap gap-3 text-[11.5px] text-[#5C615B]">
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-1 bg-[#344638] inline-block" /> Recommended Safe Route</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-1 bg-[#B58A3B] inline-block" /> Original (Disrupted)</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-1 bg-[#A34747] inline-block" /> Excluded (Unsafe / Restricted)</span>
      </div>
      <div ref={ref} style={{ height: '300px', width: '100%' }} />
    </div>
  );
}

export function DriverSafeRoute() {
  const [recs, setRecs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const toast = useToast();

  const load = () => {
    setLoading(true);
    api.get('/api/orchestration/safe-routes/recommendations').then(setRecs).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const decide = async (id, decision) => {
    setBusyId(`${id}-${decision}`);
    try {
      await api.post(`/api/orchestration/safe-routes/recommendations/${id}/decision`, {
        decision,
        note: decision === 'accepted' ? 'Driver accepted safe bypass recommendation.' : 'Driver chose to remain on current route.',
      });
      toast.success(`Route recommendation ${decision}. Driver remains in control.`);
      load();
    } catch (e) { toast.error(e.message); }
    finally { setBusyId(null); }
  };

  if (loading) return <LoadingState label="Evaluating adaptive safe-route recommendations…" />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Adaptive Safe-Route Intelligence"
        subtitle="Advisory alternative routes scored transparently on safety, vehicle suitability, congestion, and ETA — drivers always retain full control"
      />

      {recs.length === 0 ? (
        <EmptyState title="No active reroute suggestions" description="Your assigned corridor is clear. If congestion or a closure occurs, scored recommendations will appear here." />
      ) : recs.map((r) => (
        <Card key={r.id} className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#EAE8E0]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[12px] font-semibold text-[#344638]">{r.recommendation_code}</span>
                <Badge tone={r.data_label === 'safety_verified' ? 'success' : 'gold'}>
                  {r.data_label === 'safety_verified' ? 'Safety-Verified' : 'Traffic-Based (Unverified Safety Feed)'}
                </Badge>
                <StatusBadge status={r.driver_decision} />
              </div>
              <h3 className="font-serif text-[20px] font-semibold text-[#252923] mt-1">{r.recommended_name}</h3>
              <p className="text-[13px] text-[#5C615B] mt-1 max-w-3xl">{r.reason}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="text-right pr-3 border-r border-[#EAE8E0]">
                <div className="font-mono text-[22px] font-semibold text-[#344638] leading-none">{r.route_score}</div>
                <div className="text-[10.5px] uppercase text-[#777C75] mt-0.5">Score / 100</div>
              </div>
              <div className="text-right">
                <div className="font-mono text-[22px] font-semibold text-[#477653] leading-none">−{r.time_saved_min}m</div>
                <div className="text-[10.5px] uppercase text-[#777C75] mt-0.5">Est. Saved</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7">
              <SafeRouteMap candidates={r.candidates} recommendedCoords={r.recommended_coords} />
            </div>
            <div className="lg:col-span-5 space-y-3">
              <div className="grid grid-cols-2 gap-3 text-[12.5px]">
                <div className="p-3 rounded-[6px] bg-[#F6F4EE] border border-[#EAE8E0]">
                  <div className="text-[10.5px] uppercase font-semibold text-[#777C75]">Original ETA / Dist</div>
                  <div className="font-mono text-[16px] font-semibold text-[#A34747] mt-0.5">{r.original_eta_min}m · {r.original_distance_km}km</div>
                </div>
                <div className="p-3 rounded-[6px] bg-[#E5EAE1]/70 border border-[#CBD5C5]">
                  <div className="text-[10.5px] uppercase font-semibold text-[#344638]">Suggested ETA / Dist</div>
                  <div className="font-mono text-[16px] font-semibold text-[#344638] mt-0.5">{r.recommended_eta_min}m · {r.recommended_distance_km}km</div>
                </div>
              </div>

              <div className="p-3.5 rounded-[6px] bg-[#FAF8F2] border border-[#EAE8E0]">
                <div className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#777C75] mb-2">
                  Weighted Score Breakdown
                </div>
                <div className="space-y-1.5 text-[12px]">
                  {Object.entries(r.score_breakdown || {}).map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-2">
                      <span className="capitalize text-[#4C514B]">{k.replace('_', ' ')} ({Math.round(v.weight * 100)}%)</span>
                      <span className="font-mono text-[#252923] font-medium">{v.raw} → +{v.weighted}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Candidate comparison including hard-excluded shortcuts */}
          <div className="border border-[#EAE8E0] rounded-[6px] overflow-hidden">
            <div className="px-4 py-2 bg-[#F6F4EE] border-b border-[#EAE8E0] text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#5C615B]">
              Candidate Comparison (Hard Safety &amp; Vehicle Restriction Gates Enforced)
            </div>
            <div className="divide-y divide-[#EAE8E0]">
              {r.candidates.map((c) => (
                <div key={c.name} className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px] ${c.excluded ? 'bg-[#FBF3F3]/60' : ''}`}>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-medium text-[#252923]">
                      {c.excluded ? <Ban className="w-3.5 h-3.5 text-[#A34747] shrink-0" /> : <ShieldCheck className="w-3.5 h-3.5 text-[#477653] shrink-0" />}
                      <span>{c.name}</span>
                    </div>
                    <div className="text-[11.5px] text-[#777C75] mt-0.5">
                      {c.excluded ? c.exclusion_reasons.join(' · ') : c.note}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[12px] shrink-0">
                    <span>{c.eta_min}m</span>
                    <span>{c.distance_km}km</span>
                    <Badge tone={c.excluded ? 'error' : c.final_score === r.route_score ? 'olive' : 'neutral'}>
                      {c.excluded ? 'EXCLUDED' : `${c.final_score} pts`}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {r.driver_decision === 'pending' && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="text-[12px] text-[#777C75]">
                Advisory only — CampusRide never automatically redirects a moving vehicle.
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="dangerOutline" loading={busyId === `${r.id}-rejected`} onClick={() => decide(r.id, 'rejected')}>
                  <X className="w-3.5 h-3.5" /> Reject (Stay on Route)
                </Button>
                <Button size="sm" loading={busyId === `${r.id}-accepted`} onClick={() => decide(r.id, 'accepted')}>
                  <Check className="w-3.5 h-3.5" /> Accept Safe Bypass
                </Button>
              </div>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
