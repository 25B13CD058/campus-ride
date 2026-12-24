import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../../api/client';
import { Card, CardHeader } from '../../components/ui/Card';
import { ErrorBanner, LoadingState, PageHeader } from '../../components/ui/States';
import type { FleetVehicleItem } from '../../types/phase1';

const COLORS = ['#344638', '#B59A61', '#773F45', '#B58A3B', '#777C75'];

export function SupervisorAnalytics() {
  const [fleet, setFleet] = useState<FleetVehicleItem[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get('/api/supervisor/vehicles'), api.get('/api/supervisor/incidents')])
      .then(([v, i]) => {
        setFleet(v);
        setIncidents(i);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="Computing live fleet analytics…" />;
  if (error) return <ErrorBanner message={error} />;

  const occupancyData = fleet.map((v) => ({
    bus: v.vehicle_code,
    occupied: v.occupancy.occupied_seats,
    available: v.occupancy.available_seats,
  }));

  const statusCounts: Record<string, number> = {};
  fleet.forEach((v) => {
    const key = (v.trip?.status || v.status).replace(/_/g, ' ');
    statusCounts[key] = (statusCounts[key] || 0) + 1;
  });
  const statusPie = Object.entries(statusCounts).map(([name, value]) => ({ name, value }));

  const catCounts: Record<string, number> = {};
  incidents.forEach((i) => {
    const key = i.category.replace(/_/g, ' ');
    catCounts[key] = (catCounts[key] || 0) + 1;
  });
  const incidentData = Object.entries(catCounts).map(([category, count]) => ({ category, count }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        subtitle="Occupancy balance, fleet operational states, and incident category breakdown (demonstration dataset)"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader title="Occupied vs Available Seats by Bus" subtitle="Live backend occupancy snapshot" />
          <div className="h-[280px] mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={occupancyData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#EAE8E0" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="bus" tick={{ fill: '#252923', fontSize: 11, fontFamily: 'IBM Plex Mono' }} />
                <YAxis tick={{ fill: '#777C75', fontSize: 11, fontFamily: 'IBM Plex Mono' }} />
                <Tooltip contentStyle={{ background: '#FFFDF8', border: '1px solid #DEDCD3', borderRadius: 6, fontSize: 12 }} />
                <Bar dataKey="occupied" stackId="a" fill="#344638" name="Occupied" />
                <Bar dataKey="available" stackId="a" fill="#E5EAE1" name="Available" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader title="Fleet Status Mix" />
          <div className="h-[220px] mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={statusPie} dataKey="value" nameKey="name" innerRadius={46} outerRadius={78} paddingAngle={2}>
                  {statusPie.map((entry, idx) => (
                    <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ background: '#FFFDF8', border: '1px solid #DEDCD3', borderRadius: 6, fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1 text-[12px] mt-2">
            {statusPie.map((s, idx) => (
              <div key={s.name} className="flex justify-between px-2 py-1 rounded-[4px] bg-[#F6F4EE]">
                <span className="capitalize flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px]" style={{ background: COLORS[idx % COLORS.length] }} />
                  {s.name}
                </span>
                <span className="font-mono font-semibold">{s.value}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Incidents by Category" />
        <div className="h-[240px] mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={incidentData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="#EAE8E0" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="category" tick={{ fill: '#252923', fontSize: 11.5 }} />
              <YAxis allowDecimals={false} tick={{ fill: '#777C75', fontSize: 11, fontFamily: 'IBM Plex Mono' }} />
              <Tooltip contentStyle={{ background: '#FFFDF8', border: '1px solid #DEDCD3', borderRadius: 6, fontSize: 12 }} />
              <Bar dataKey="count" fill="#773F45" name="Incidents" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
