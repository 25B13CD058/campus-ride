import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, MapPinOff, Phone, Play, QrCode, Radio, Square, Wrench } from 'lucide-react';
import { api, formatDateTime } from '../../api/client';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { DemoDataNote, ErrorBanner, LoadingState, PageHeader } from '../../components/ui/States';
import { OccupancyBar } from '../../components/OccupancyBar';
import { useToast } from '../../components/ui/Toast';

export function DriverDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [gpsStatus, setGpsStatus] = useState('idle');
  const watchRef = useRef(null);
  const toast = useToast();

  const load = () => {
    setLoading(true);
    api.get('/api/driver/dashboard').then(setData).catch((e) => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
    return () => { if (watchRef.current) navigator.geolocation?.clearWatch(watchRef.current); };
  }, []);

  const startTrip = async () => {
    try { const r = await api.post('/api/driver/trips/start', { direction: 'morning' }); toast.success(`Started ${r.trip_code}.`); load(); }
    catch (e) { toast.error(e.message); }
  };
  const endTrip = async () => {
    if (!data?.active_trip) return;
    try {
      const r = await api.patch(`/api/driver/trips/${data.active_trip.id}`, { status: 'completed' });
      toast.success(`Trip completed. ${r.reconciliation?.note || ''}`);
      if (watchRef.current) { navigator.geolocation?.clearWatch(watchRef.current); watchRef.current = null; }
      setGpsStatus('idle');
      load();
    } catch (e) { toast.error(e.message); }
  };

  const startGpsSharing = () => {
    if (!data?.active_trip) return toast.error('Start a trip before sharing GPS.');
    if (!navigator.geolocation) { setGpsStatus('denied'); return toast.error('Geolocation API unavailable.'); }
    setGpsStatus('sharing');
    watchRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        try {
          await api.post('/api/driver/gps/ping', {
            trip_id: data.active_trip.id,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            speed_kmh: pos.coords.speed != null ? Math.max(0, pos.coords.speed * 3.6) : 0,
            accuracy_m: pos.coords.accuracy,
          });
        } catch { setGpsStatus('error'); }
      },
      () => { setGpsStatus('denied'); toast.error('GPS permission denied or unavailable.'); },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  const { driver, vehicle: v, occupancy, active_trip: trip, next_stop, recent_scans, supervisor_contact } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Driver Console — ${driver.full_name}`}
        subtitle={`ADITYA UNIVERSITY · ${driver.employee_code} · ${v?.registration_number || 'Unassigned'}`}
        badge={<DemoDataNote text="Demo driver console" />}
        actions={
          <>
            <Link to="/driver/scanner"><Button size="sm"><QrCode className="w-4 h-4" /> Open QR Scanner</Button></Link>
            <Link to="/driver/breakdown"><Button variant="dangerOutline" size="sm"><Wrench className="w-4 h-4" /> Report Breakdown</Button></Link>
          </>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#EAE8E0]">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#777C75]">Live Vehicle Occupancy</div>
            <h2 className="font-serif text-[22px] font-semibold mt-0.5">BUS {v?.registration_number || '—'}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {trip ? (
              <>
                <Button size="sm" variant={gpsStatus === 'sharing' ? 'sage' : 'secondary'} onClick={startGpsSharing}>
                  {gpsStatus === 'sharing' ? <Radio className="w-4 h-4" /> : <MapPin className="w-4 h-4" />}
                  {gpsStatus === 'sharing' ? 'GPS Sharing Active' : 'Share Device GPS'}
                </Button>
                <Button size="sm" variant="danger" onClick={endTrip}><Square className="w-3.5 h-3.5" /> End Trip</Button>
              </>
            ) : (
              <Button size="sm" onClick={startTrip}><Play className="w-3.5 h-3.5" /> Start Trip</Button>
            )}
          </div>
        </div>
        <div className="pt-4"><OccupancyBar occupancy={occupancy} /></div>
        {gpsStatus === 'denied' && (
          <div className="mt-4 px-3.5 py-2.5 rounded-[6px] bg-[#FBF3F3] border border-[#DFC0C0] text-[12.5px] text-[#8C3737] flex items-center gap-2">
            <MapPinOff className="w-4 h-4 shrink-0" />
            <span>GPS permission denied or unavailable. No fabricated coordinates transmitted.</span>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader title="Recent Boarding Activity" subtitle={trip ? trip.trip_code : 'No active trip'} action={trip && <StatusBadge status={trip.status} />} />
          {recent_scans.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[#777C75]">No QR scans recorded yet on this trip.</p>
          ) : (
            <div className="divide-y divide-[#EAE8E0] mt-2">
              {recent_scans.map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between text-[13px]">
                  <div><span className="font-medium">{s.student_name}</span><span className="font-mono text-[11px] text-[#777C75] ml-2">{s.student_code}</span><div className="text-[11px] text-[#777C75]">{s.stop_name} · {formatDateTime(s.timestamp)}</div></div>
                  <StatusBadge status={s.status} />
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card>
          <CardHeader title="Next Stop & Desk" />
          <div className="mt-3 space-y-3 text-[13px]">
            <div className="p-3 rounded-[6px] bg-[#F6F4EE] border border-[#EAE8E0]">
              <div className="text-[11px] uppercase font-semibold text-[#777C75]">Next Stop</div>
              <div className="font-semibold mt-0.5">{next_stop?.name || '—'}</div>
              <div className="font-mono text-[12px] text-[#344638]">Scheduled: {next_stop?.time || '—'}</div>
            </div>
            <div className="p-3 rounded-[6px] bg-[#FAF8F2] border border-[#EAE8E0]">
              <div className="text-[11px] uppercase font-semibold text-[#777C75]">Supervisor</div>
              <div className="font-semibold mt-0.5">{supervisor_contact.name}</div>
              <a href={`tel:${supervisor_contact.phone}`} className="font-mono text-[#344638] inline-flex items-center gap-1 mt-1"><Phone className="w-3.5 h-3.5" /> {supervisor_contact.phone}</a>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
