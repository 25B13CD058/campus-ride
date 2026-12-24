import React, { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../../api/client';
import { Card } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/Badge';
import { ErrorBanner, LoadingState, PageHeader } from '../../components/ui/States';
import type { SupervisorStudentRow } from '../../types/phase1';

export function SupervisorStudents() {
  const [students, setStudents] = useState<SupervisorStudentRow[]>([]);
  const [query, setQuery] = useState('');
  const [routeFilter, setRouteFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    api
      .get('/api/supervisor/students')
      .then((res: SupervisorStudentRow[]) => setStudents(res))
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const routes = useMemo(
    () => Array.from(new Set(students.map((s) => s.route_code).filter(Boolean) as string[])).sort(),
    [students]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((s) => {
      if (routeFilter !== 'all' && s.route_code !== routeFilter) return false;
      if (!q) return true;
      return (
        s.full_name.toLowerCase().includes(q) ||
        s.student_code.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        (s.vehicle_reg || '').toLowerCase().includes(q)
      );
    });
  }, [students, query, routeFilter]);

  if (loading) return <LoadingState label="Loading enrolled student roster…" />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Students"
        subtitle="Enrolled Aditya University transport pass holders, opaque QR identifiers, and bus allocations"
      />

      <Card padding="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#777C75] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search student ID, name, department, or bus…"
              className="w-full pl-9 pr-3 py-2 text-[13px] bg-[#FFFDF8] border border-[#DEDCD3] rounded-[6px] focus:outline-none focus:border-[#344638]"
            />
          </div>
          <select
            value={routeFilter}
            onChange={(e) => setRouteFilter(e.target.value)}
            className="px-3 py-2 text-[13px] bg-[#FFFDF8] border border-[#DEDCD3] rounded-[6px] focus:outline-none focus:border-[#344638]"
            aria-label="Filter by route"
          >
            <option value="all">All Routes</option>
            {routes.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <span className="font-mono text-[12px] text-[#777C75]">{filtered.length} students</span>
        </div>
      </Card>

      <div className="overflow-x-auto border border-[#DEDCD3] rounded-[8px] bg-[#FFFDF8]">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-[#F6F4EE] border-b border-[#DEDCD3] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#5C615B]">
              <th className="px-4 py-2.5">Student ID</th>
              <th className="px-4 py-2.5">Name / Department</th>
              <th className="px-4 py-2.5">QR Token (Opaque)</th>
              <th className="px-4 py-2.5">Assigned Bus</th>
              <th className="px-4 py-2.5">Pickup Stop</th>
              <th className="px-4 py-2.5">Pass Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE8E0] text-[13px]">
            {filtered.map((s) => (
              <tr key={s.id} className="hover:bg-[#FAF8F2]">
                <td className="px-4 py-3 font-mono text-[12.5px] font-semibold text-[#344638]">{s.student_code}</td>
                <td className="px-4 py-3">
                  <div className="font-medium text-[#252923]">{s.full_name}</div>
                  <div className="text-[11.5px] text-[#777C75]">{s.department}</div>
                </td>
                <td className="px-4 py-3 font-mono text-[11.5px] text-[#5C615B]">{s.qr_token}</td>
                <td className="px-4 py-3">
                  {s.vehicle_reg ? (
                    <div>
                      <span className="font-mono text-[12px] font-medium text-[#252923]">{s.vehicle_reg}</span>
                      <span className="font-mono text-[11px] text-[#777C75] ml-1.5">{s.route_code}</span>
                    </div>
                  ) : (
                    <span className="text-[#9A9E98]">Unallocated</span>
                  )}
                </td>
                <td className="px-4 py-3 text-[12.5px] text-[#4C514B]">{s.pickup_stop || '—'}</td>
                <td className="px-4 py-3"><StatusBadge status={s.pass_status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
