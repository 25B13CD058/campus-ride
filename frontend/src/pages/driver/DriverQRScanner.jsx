import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, CameraOff, CheckCircle2, CloudOff, QrCode, Upload } from 'lucide-react';
import { api } from '../../api/client';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { ErrorBanner, LoadingState, PageHeader } from '../../components/ui/States';
import { OccupancyBar } from '../../components/OccupancyBar';
import { useToast } from '../../components/ui/Toast';

const OFFLINE_KEY = 'campusride_offline_scans';

export function DriverQRScanner() {
  const [dash, setDash] = useState(null);
  const [mode, setMode] = useState('board');
  const [stopId, setStopId] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const [camActive, setCamActive] = useState(false);
  const [camError, setCamError] = useState('');
  const [offlineQueue, setOfflineQueue] = useState(() => { try { return JSON.parse(localStorage.getItem(OFFLINE_KEY) || '[]'); } catch { return []; } });
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const toast = useToast();

  const load = () => { api.get('/api/driver/dashboard').then((d) => { setDash(d); if (d.route?.stops?.length && !stopId) setStopId(String(d.route.stops[0].id)); }); };
  useEffect(() => { load(); return () => stopCam(); }, []);

  const stopCam = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamActive(false);
  };

  const startCam = async () => {
    setCamError('');
    if (!navigator.mediaDevices?.getUserMedia) return setCamError('Camera API unavailable. Use manual token entry below.');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      setCamActive(true);
      if ('BarcodeDetector' in window) {
        const det = new window.BarcodeDetector({ formats: ['qr_code'] });
        timerRef.current = setInterval(async () => {
          if (!videoRef.current) return;
          try {
            const codes = await det.detect(videoRef.current);
            if (codes.length && codes[0].rawValue) { setToken(codes[0].rawValue); stopCam(); submitScan(codes[0].rawValue); }
          } catch {}
        }, 500);
      } else {
        setCamError('Camera active. Use manual token input below if BarcodeDetector is unsupported.');
      }
    } catch { setCamError('Camera permission denied. Use token input fallback below.'); }
  };

  const submitScan = async (override) => {
    const qr = (override ?? token).trim();
    if (!qr) return;
    setBusy(true);
    if (!navigator.onLine) {
      const next = [{ qr_token: qr, mode, stop_id: stopId ? Number(stopId) : null, queued_at: new Date().toISOString() }, ...offlineQueue];
      setOfflineQueue(next);
      localStorage.setItem(OFFLINE_KEY, JSON.stringify(next));
      toast.info('Offline: queued locally (marked unverified).');
      setBusy(false);
      return;
    }
    try {
      const res = await api.post('/api/driver/scan', { qr_token: qr, mode, stop_id: stopId ? Number(stopId) : null, trip_id: dash?.active_trip?.id || null });
      setLastResult(res);
      if (res.success) toast.success(res.message); else toast.info(res.message);
      setToken('');
      load();
    } catch (err) {
      setLastResult({ success: false, message: err.message });
      toast.error(err.message);
    } finally { setBusy(false); }
  };

  const syncQueue = async () => {
    let n = 0; const rem = [];
    for (const item of offlineQueue) {
      try { await api.post('/api/driver/scan', { ...item, offline_sync: true, trip_id: dash?.active_trip?.id || null }); n++; }
      catch { rem.push(item); }
    }
    setOfflineQueue(rem);
    localStorage.setItem(OFFLINE_KEY, JSON.stringify(rem));
    toast.success(`Synced ${n} offline scan(s).`);
    load();
  };

  if (!dash) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="Smart QR Student ID Scanner" subtitle={`Bus ${dash.vehicle?.registration_number || '—'} · Validates opaque QR tokens & live capacity`} actions={offlineQueue.length > 0 && <Button size="sm" variant="secondary" onClick={syncQueue}><Upload className="w-4 h-4" /> Sync Queue ({offlineQueue.length})</Button>} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-5">
          <Card>
            <CardHeader title="Camera & Token Verification" action={camActive ? <Button size="xs" variant="dangerOutline" onClick={stopCam}><CameraOff className="w-3.5 h-3.5" /> Stop</Button> : <Button size="xs" onClick={startCam}><Camera className="w-3.5 h-3.5" /> Start Camera</Button>} />
            <div className="mt-4 space-y-4">
              {camActive && <div className="rounded-[6px] overflow-hidden bg-[#252923] aspect-video"><video ref={videoRef} muted playsInline className="w-full h-full object-cover" /></div>}
              {camError && <ErrorBanner message={camError} />}
              <div className="grid grid-cols-2 gap-3">
                <Select label="Scan Mode" value={mode} onChange={(e) => setMode(e.target.value)}><option value="board">Boarding (+1)</option><option value="exit">Exit (-1)</option></Select>
                <Select label="Stop" value={stopId} onChange={(e) => setStopId(e.target.value)}>{(dash.route?.stops || []).map((s) => <option key={s.id} value={s.id}>#{s.sequence_order} {s.name}</option>)}</Select>
              </div>
              <div className="flex gap-2 items-end">
                <div className="flex-1"><Input label="Opaque QR Token" placeholder="AUQR-..." value={token} onChange={(e) => setToken(e.target.value)} /></div>
                <Button size="md" loading={busy} onClick={() => submitScan()}><QrCode className="w-4 h-4" /> Verify</Button>
              </div>
              <div className="pt-3 border-t border-[#EAE8E0]">
                <div className="text-[11px] uppercase font-semibold text-[#777C75] mb-2">Demo Student QR Passes</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(dash.demo_qr_samples || []).map((s) => (
                    <button key={s.qr_token} type="button" onClick={() => { setToken(s.qr_token); submitScan(s.qr_token); }} className="text-left p-2.5 rounded-[6px] border border-[#DEDCD3] bg-[#FAF8F2] hover:border-[#344638]">
                      <div className="text-[12.5px] font-semibold">{s.full_name}</div>
                      <div className="font-mono text-[11px] text-[#344638]">{s.qr_token}</div>
                      <div className="text-[11px] text-[#777C75]">{s.student_code} · {s.assigned_bus}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </Card>
          {lastResult && (
            <Card className={lastResult.success ? 'border-l-4 border-l-[#477653]' : 'border-l-4 border-l-[#773F45]'}>
              <div className="flex gap-3 text-[13px]">
                {lastResult.success ? <CheckCircle2 className="w-5 h-5 text-[#477653] shrink-0" /> : <AlertTriangle className="w-5 h-5 text-[#773F45] shrink-0" />}
                <div className="space-y-1.5">
                  <div className="font-semibold">{lastResult.message}</div>
                  {lastResult.alternative?.recommended_vehicle && (
                    <div className="p-2.5 rounded-[5px] bg-[#F4EFE1] border border-[#DFD2B0] text-[12px]">
                      Recommended: <strong className="font-mono">{lastResult.alternative.recommended_vehicle.registration_number}</strong> ({lastResult.alternative.recommended_vehicle.available_seats} free) · Code <span className="font-mono">{lastResult.alternative.reservation_code}</span>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          )}
        </div>
        <div className="lg:col-span-5 space-y-4">
          <Card><CardHeader title="Real-Time Seat Occupancy" /><div className="pt-4"><OccupancyBar occupancy={dash.occupancy} /></div></Card>
          {offlineQueue.length > 0 && <Card className="bg-[#FAF8F2]"><div className="flex items-center gap-2 text-[13px] font-semibold text-[#8F6B24]"><CloudOff className="w-4 h-4" /> Offline Queue: {offlineQueue.length} pending</div></Card>}
        </div>
      </div>
    </div>
  );
}
