import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Bus, CalendarCheck, GitBranch, MapPin, Phone, ShieldAlert } from 'lucide-react';
import { api, formatDateTime } from '../../api/client';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { DemoDataNote, ErrorBanner, LoadingState, PageHeader, StatCard } from '../../components/ui/States';
import { BrandLogo } from '../../components/BrandLogo';
import { AdityaLogoPlaceholder } from '../../components/AdityaLogoPlaceholder';
import { OccupancyBar } from '../../components/OccupancyBar';

export function StudentDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    api.get('/api/student/dashboard').then(setData).catch((e) => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(load, []);

  if (loading) return <LoadingState label="Loading Aditya University student pass…" />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  const { student, assignment, supervisor_contact, active_reservation, attendance_summary, notifications } = data;
  const v = assignment?.vehicle;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${student.full_name}`}
        subtitle={`ADITYA UNIVERSITY · ${student.department} · ID ${student.student_code}`}
        badge={<DemoDataNote text="Demo pass & telemetry" />}
        actions={
          <>
            <Link to="/student/allocation"><Button variant="secondary" size="sm"><GitBranch className="w-4 h-4" /> Seat Allocation</Button></Link>
            <Link to="/student/emergency"><Button variant="danger" size="sm"><ShieldAlert className="w-4 h-4" /> Emergency Help</Button></Link>
          </>
        }
      />

      {active_reservation && (
        <div className="p-4 rounded-[8px] bg-[#F4EFE1] border border-[#DFD2B0] flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold text-[13.5px] text-[#252923]">
              Alternative Seat Reservation Active — <span className="font-mono">{active_reservation.reservation_code}</span>
            </div>
            <p className="text-[12.5px] text-[#5C615B] mt-0.5">{active_reservation.reason} · Assigned Bus: <span className="font-mono font-medium">{active_reservation.vehicle_reg}</span></p>
          </div>
          <StatusBadge status={active_reservation.status} />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Assigned Bus" value={v ? v.vehicle_code : 'None'} sub={v ? v.registration_number : 'Pending'} icon={Bus} accent="olive" />
        <StatCard label="Available Seats" value={v?.occupancy ? `${v.occupancy.available_seats} / ${v.occupancy.total_seats}` : '—'} sub={v?.occupancy ? `${v.occupancy.occupancy_pct}% occupied` : ''} icon={GitBranch} accent={v?.occupancy?.occupancy_status === 'full' ? 'burgundy' : 'success'} />
        <StatCard label="Next Arrival ETA" value={assignment?.eta_minutes ? `${assignment.eta_minutes} min` : 'No Live ETA'} sub={v?.gps_freshness?.label || 'GPS offline'} icon={MapPin} accent="gold" />
        <StatCard label="Attendance Rate" value={`${attendance_summary.rate}%`} sub={`${attendance_summary.present + attendance_summary.late}/${attendance_summary.total} sessions`} icon={CalendarCheck} accent="neutral" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="flex flex-col items-center text-center">
          <div className="w-full pb-3 border-b border-[#EAE8E0] mb-4 flex flex-col items-center">
            <AdityaLogoPlaceholder compact className="mb-2" />
            <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#777C75]">CampusRide Smart Boarding Pass</div>
            <div className="font-serif text-[17px] font-semibold text-[#252923] mt-0.5">Student QR ID</div>
          </div>
          <div className="p-3 bg-white border border-[#DEDCD3] rounded-[8px]">
            <QRCodeSVG value={student.qr_token} size={160} fgColor="#252923" bgColor="#FFFFFF" level="M" />
          </div>
          <div className="font-mono text-[13px] font-semibold text-[#344638] mt-3">{student.qr_token}</div>
          <div className="text-[11.5px] text-[#777C75] mt-1 max-w-[230px]">
            Opaque verification token only — no personal data or password encoded. Present to driver camera on boarding &amp; exit.
          </div>
          <div className="mt-3 flex items-center gap-2">
            <StatusBadge status={student.pass_status} />
            <Badge tone={student.fee_paid ? 'success' : 'warning'}>{student.fee_paid ? 'Fee Cleared' : 'Fee Pending'}</Badge>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title={assignment?.route ? `${assignment.route.route_code} — ${assignment.route.name}` : 'Bus Assignment'}
            subtitle={v ? `${v.registration_number} · ${v.model}` : 'No vehicle assigned'}
            action={assignment?.trip && <StatusBadge status={assignment.trip.status} />}
          />
          {v ? (
            <div className="pt-4 space-y-5">
              <OccupancyBar occupancy={v.occupancy} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-[6px] bg-[#F6F4EE] border border-[#EAE8E0]">
                  <div className="text-[11px] uppercase font-semibold text-[#777C75]">Pickup Stop</div>
                  <div className="text-[14px] font-semibold text-[#252923] mt-1">{assignment.pickup_stop?.name || '—'}</div>
                  <div className="text-[12px] text-[#777C75] mt-0.5">{assignment.pickup_stop?.landmark}</div>
                </div>
                <div className="p-3.5 rounded-[6px] bg-[#F6F4EE] border border-[#EAE8E0]">
                  <div className="text-[11px] uppercase font-semibold text-[#777C75]">Drop-off Stop</div>
                  <div className="text-[14px] font-semibold text-[#252923] mt-1">{assignment.dropoff_stop?.name || '—'}</div>
                  <div className="text-[12px] font-mono text-[#344638] mt-0.5">Seat: {assignment.seat_label || 'Open'}</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#EAE8E0] text-[12.5px]">
                <div><span className="text-[#777C75]">Driver: </span><strong>{assignment.driver?.name || '—'}</strong><span className="font-mono text-[#344638] ml-2">{assignment.driver?.phone}</span></div>
                <div className="flex items-center gap-1.5 text-[#5C615B]"><Phone className="w-3.5 h-3.5 text-[#344638]" /><span>Supervisor: <span className="font-mono text-[#344638] font-medium">{supervisor_contact.phone}</span></span></div>
              </div>
            </div>
          ) : (
            <p className="py-10 text-center text-[#777C75]">No active bus allocation found.</p>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title="Recent Notifications" action={<Link to="/student/notifications" className="text-[12px] text-[#344638] font-medium hover:underline">View All</Link>} />
        <div className="divide-y divide-[#EAE8E0] mt-2">
          {notifications.map((n) => (
            <div key={n.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[13.5px] font-medium text-[#252923]">{n.title}</div>
                <p className="text-[12.5px] text-[#5C615B] mt-0.5">{n.message}</p>
                <div className="font-mono text-[11px] text-[#9A9E98] mt-1">{formatDateTime(n.created_at)}</div>
              </div>
              <StatusBadge status={n.priority} />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
