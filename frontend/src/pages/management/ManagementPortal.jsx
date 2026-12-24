import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Bus, CalendarCheck, GitBranch, TrendingUp, Users, Wallet, Wrench } from 'lucide-react';
import { api, formatCurrency, formatDateTime } from '../../api/client';
import { Card, CardHeader } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/Badge';
import { DemoDataNote, LoadingState, PageHeader, StatCard, Table } from '../../components/ui/States';
import { OccupancyBar } from '../../components/OccupancyBar';

const COLORS = ['#344638', '#B59A61', '#773F45', '#B58A3B'];

export function ManagementOverview() {
  const [data, setData] = useState(null);
  useEffect(() => { api.get('/api/management/overview').then(setData); }, []);
  if (!data) return <LoadingState />;
  const { kpis, monthly_financials, fleet_status } = data;
  return (
    <div className="space-y-6">
      <PageHeader title="Executive Oversight Overview" subtitle="ADITYA UNIVERSITY · Read-only fleet, occupancy, punctuality, safety & expenditure reporting" badge={<DemoDataNote text="Read-only executive brief" />} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Active Fleet" value={`${kpis.active_fleet}/${kpis.total_fleet}`} icon={Bus} accent="olive" />
        <StatCard label="Avg Occupancy" value={`${kpis.avg_seat_occupancy_pct}%`} icon={Users} accent="gold" />
        <StatCard label="Punctuality" value={`${kpis.punctuality_pct}%`} icon={TrendingUp} accent="success" />
        <StatCard label="Attendance" value={`${kpis.monthly_attendance_pct}%`} icon={CalendarCheck} accent="olive" />
        <StatCard label="Breakdowns" value={kpis.breakdown_count} icon={AlertTriangle} accent={kpis.breakdown_count > 0 ? 'burgundy' : 'success'} />
        <StatCard label="Reassignments" value={kpis.reassignment_count} icon={GitBranch} accent="gold" />
        <StatCard label="Total Incidents" value={kpis.total_incidents} icon={AlertTriangle} accent="burgundy" />
        <StatCard label="Maintenance Spend" value={formatCurrency(kpis.maintenance_expenditure)} icon={Wrench} accent="neutral" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader title="6-Month Revenue vs Expenditure" />
          <div className="h-[260px] mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthly_financials}><CartesianGrid stroke="#EAE8E0" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="month" tick={{ fill: '#777C75', fontSize: 11, fontFamily: 'IBM Plex Mono' }} /><YAxis tickFormatter={(v) => `${Math.round(v / 1000)}k`} tick={{ fill: '#777C75', fontSize: 11, fontFamily: 'IBM Plex Mono' }} /><Tooltip formatter={(v) => formatCurrency(v)} /><Line type="monotone" dataKey="revenue" stroke="#344638" strokeWidth={2.5} /><Line type="monotone" dataKey="expense" stroke="#773F45" strokeWidth={2.5} /></LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHeader title="Fleet Readiness" />
          <div className="h-[210px] mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart><Pie data={fleet_status} dataKey="count" nameKey="status" innerRadius={48} outerRadius={78} paddingAngle={2}>{fleet_status.map((e, i) => <Cell key={e.status} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip /></PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}

export function ManagementFleet() {
  const [data, setData] = useState(null);
  useEffect(() => { api.get('/api/management/fleet-performance').then(setData); }, []);
  if (!data) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="Fleet Performance" subtitle="Read-only vehicle capacity, occupancy, fuel, and operating cost metrics" />
      <Table keyField="vehicle_id" data={data.items} columns={[
        { key: 'registration_number', header: 'Bus', render: (b) => <span className="font-mono font-semibold text-[#344638]">{b.registration_number}</span> },
        { key: 'route_code', header: 'Route', render: (b) => <span className="font-mono">{b.route_code}</span> },
        { key: 'occupancy', header: 'Occupancy', render: (b) => <OccupancyBar occupancy={b} compact /> },
        { key: 'odometer_km', header: 'Odometer', render: (b) => <span className="font-mono">{b.odometer_km.toLocaleString('en-IN')} km</span> },
        { key: 'monthly_operating_cost', header: 'Monthly Cost', render: (b) => <span className="font-mono">{formatCurrency(b.monthly_operating_cost)}</span> },
        { key: 'vehicle_status', header: 'Status', render: (b) => <StatusBadge status={b.vehicle_status} /> },
      ]} />
    </div>
  );
}

export function ManagementRoutes() {
  const [data, setData] = useState(null);
  useEffect(() => { api.get('/api/management/route-analytics').then(setData); }, []);
  if (!data) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="Route Analytics" subtitle="Corridor-wise passenger volume, seat load, and average delay" />
      <Table keyField="route_code" data={data.items} columns={[
        { key: 'route_code', header: 'Route', render: (r) => <span className="font-mono font-semibold text-[#344638]">{r.route_code}</span> },
        { key: 'name', header: 'Corridor' },
        { key: 'zone', header: 'Zone' },
        { key: 'vehicle_reg', header: 'Bus', render: (r) => <span className="font-mono">{r.vehicle_reg}</span> },
        { key: 'occupancy_pct', header: 'Occupancy', render: (r) => <span className="font-mono">{r.occupied_seats}/{r.total_seats} ({r.occupancy_pct}%)</span> },
        { key: 'avg_delay_min', header: 'Avg Delay', render: (r) => <span className="font-mono">{r.avg_delay_min} min</span> },
      ]} />
    </div>
  );
}

export function ManagementOccupancy() {
  const [data, setData] = useState(null);
  useEffect(() => { api.get('/api/management/fleet-performance').then(setData); }, []);
  if (!data) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="Occupancy Reports" subtitle="Read-only live seat occupancy distribution across Aditya University fleet" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {data.items.map((v) => <Card key={v.vehicle_id}><CardHeader title={v.registration_number} subtitle={`${v.route_code} · ${v.model}`} /><div className="pt-4"><OccupancyBar occupancy={v} /></div></Card>)}
      </div>
    </div>
  );
}

export function ManagementAttendance() {
  const [data, setData] = useState(null);
  useEffect(() => { api.get('/api/management/attendance-analytics').then(setData); }, []);
  if (!data) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="Attendance Analytics" subtitle="Monthly boarding trends across university corridors" />
      <div className="grid grid-cols-3 gap-4">
        <StatCard label="Present" value={data.present} icon={CalendarCheck} accent="success" />
        <StatCard label="Late" value={data.late} icon={CalendarCheck} accent="gold" />
        <StatCard label="Absent" value={data.absent} icon={CalendarCheck} accent="burgundy" />
      </div>
      <Card>
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.trend}><CartesianGrid stroke="#EAE8E0" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} tick={{ fontSize: 11, fontFamily: 'IBM Plex Mono' }} /><YAxis /><Tooltip /><Bar dataKey="present" stackId="a" fill="#344638" /><Bar dataKey="late" stackId="a" fill="#B59A61" /><Bar dataKey="absent" stackId="a" fill="#773F45" /></BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}

export function ManagementIncidents() {
  const [data, setData] = useState(null);
  useEffect(() => { api.get('/api/management/incident-reports').then(setData); }, []);
  if (!data) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="Incident Reports" subtitle="Breakdown, unexpected stop, route deviation, and safety analytics" />
      <Card><div className="h-[220px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.by_category}><CartesianGrid stroke="#EAE8E0" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="category" tick={{ fontSize: 11.5 }} /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="#773F45" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
      <Table keyField="incident_code" data={data.items} columns={[
        { key: 'incident_code', header: 'Code', render: (i) => <span className="font-mono text-[#344638]">{i.incident_code}</span> },
        { key: 'vehicle_reg', header: 'Bus', render: (i) => <span className="font-mono">{i.vehicle_reg}</span> },
        { key: 'title', header: 'Summary' },
        { key: 'severity', header: 'Severity', render: (i) => <StatusBadge status={i.severity} /> },
        { key: 'status', header: 'Status', render: (i) => <StatusBadge status={i.status} /> },
        { key: 'created_at', header: 'Time', render: (i) => <span className="font-mono text-[11px]">{formatDateTime(i.created_at)}</span> },
      ]} />
    </div>
  );
}

export function ManagementMaintenance() {
  const [data, setData] = useState(null);
  useEffect(() => { api.get('/api/management/maintenance-reports').then(setData); }, []);
  if (!data) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="Maintenance Reports" subtitle={`Total recorded expenditure: ${formatCurrency(data.total_expenditure)}`} />
      <Table data={data.items} columns={[
        { key: 'vehicle_reg', header: 'Bus', render: (m) => <span className="font-mono font-semibold">{m.vehicle_reg}</span> },
        { key: 'maintenance_type', header: 'Type', render: (m) => <span className="capitalize">{m.maintenance_type.replace('_', ' ')}</span> },
        { key: 'service_date', header: 'Service Date', render: (m) => <span className="font-mono">{m.service_date}</span> },
        { key: 'cost', header: 'Cost', render: (m) => <span className="font-mono">{formatCurrency(m.cost)}</span> },
        { key: 'status', header: 'Status', render: (m) => <StatusBadge status={m.status} /> },
      ]} />
    </div>
  );
}

export function ManagementStatistics() {
  const [data, setData] = useState(null);
  useEffect(() => { api.get('/api/management/statistics').then(setData); }, []);
  if (!data) return <LoadingState />;
  return (
    <div className="space-y-6">
      <PageHeader title="Transport Statistics" subtitle="Department-wise participation, pass fees, and 6-month financial totals" />
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <StatCard label="Students" value={data.total_students} icon={Users} accent="olive" />
        <StatCard label="Fees Paid" value={data.fee_paid} icon={Wallet} accent="success" />
        <StatCard label="6M Revenue" value={formatCurrency(data.total_revenue_6m)} icon={Wallet} accent="gold" />
        <StatCard label="6M Expense" value={formatCurrency(data.total_expense_6m)} icon={Wallet} accent="burgundy" />
      </div>
      <Card><CardHeader title="Students by Academic Department" /><div className="h-[260px] mt-4"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.by_department} layout="vertical"><CartesianGrid stroke="#EAE8E0" strokeDasharray="3 3" horizontal={false} /><XAxis type="number" /><YAxis type="category" dataKey="department" width={160} tick={{ fontSize: 11.5 }} /><Tooltip /><Bar dataKey="students" fill="#344638" radius={[0, 3, 3, 0]} /></BarChart></ResponsiveContainer></div></Card>
    </div>
  );
}
