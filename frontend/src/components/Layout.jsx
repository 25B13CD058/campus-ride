import React, { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  BarChart3,
  Bell,
  Bus,
  CalendarCheck,
  ChevronRight,
  Clock,
  FileBarChart2,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  MessageSquare,
  Navigation,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  Radio,
  Route as RouteIcon,
  Settings,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  UserCircle,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { AdityaLogoPlaceholder } from './AdityaLogoPlaceholder';
import { ROLE_LABELS, useAuth } from '../context/AuthContext';

export const PORTAL_NAV = {
  student: [
    { label: 'Dashboard', to: '/student', icon: LayoutDashboard, end: true },
    { label: 'My Bus', to: '/student/my-bus', icon: Bus },
    { label: 'My Route', to: '/student/my-route', icon: Map },
    { label: 'Seat Allocation', to: '/student/allocation', icon: GitBranch },
    { label: 'Attendance', to: '/student/attendance', icon: CalendarCheck },
    { label: 'Notifications', to: '/student/notifications', icon: Bell },
    { label: 'Report a Problem', to: '/student/report', icon: AlertTriangle },
    { label: 'Emergency Help', to: '/student/emergency', icon: ShieldAlert },
    { label: 'Profile', to: '/student/profile', icon: UserCircle },
  ],
  driver: [
    { label: 'Dashboard', to: '/driver', icon: LayoutDashboard, end: true },
    { label: 'My Bus', to: '/driver/my-bus', icon: Bus },
    { label: 'My Route', to: '/driver/my-route', icon: Map },
    { label: 'Safe-Route Alerts', to: '/driver/safe-route', icon: Navigation },
    { label: 'QR Scanner', to: '/driver/scanner', icon: QrCode },
    { label: 'Passenger Occupancy', to: '/driver/occupancy', icon: Users },
    { label: 'Trip Management', to: '/driver/trips', icon: Activity },
    { label: 'Student List', to: '/driver/students', icon: UserCheck },
    { label: 'Report Breakdown', to: '/driver/breakdown', icon: Wrench },
    { label: 'Report Delay', to: '/driver/delay', icon: Clock },
    { label: 'Emergency', to: '/driver/emergency', icon: ShieldAlert },
    { label: 'Profile', to: '/driver/profile', icon: UserCircle },
  ],
  supervisor: [
    { label: 'Dashboard', to: '/supervisor', icon: LayoutDashboard, end: true },
    { label: 'Fleet', to: '/supervisor/buses', icon: Bus },
    { label: 'Routes', to: '/supervisor/routes', icon: RouteIcon },
    { label: 'Students', to: '/supervisor/students', icon: Users },
    { label: 'Incidents', to: '/supervisor/incidents', icon: AlertTriangle },
    { label: 'Analytics', to: '/supervisor/analytics', icon: BarChart3 },
    { label: 'Settings', to: '/supervisor/settings', icon: Settings },
    { label: 'Live Fleet Map', to: '/supervisor/map', icon: Radio },
    { label: 'Safe-Route Engine', to: '/supervisor/safe-routes', icon: Navigation },
    { label: 'Disruption Recovery', to: '/supervisor/recovery', icon: GitBranch },
    { label: 'Seat Occupancy', to: '/supervisor/occupancy', icon: Users },
    { label: 'Active Trips', to: '/supervisor/trips', icon: Activity },
    { label: 'Bus Allocation', to: '/supervisor/allocations', icon: GitBranch },
    { label: 'Student Boarding', to: '/supervisor/boarding', icon: UserCheck },
    { label: 'Unexpected Stops', to: '/supervisor/unexpected-stops', icon: AlertOctagon },
    { label: 'Route Deviations', to: '/supervisor/deviations', icon: Navigation },
    { label: 'Breakdown Mgmt', to: '/supervisor/breakdowns', icon: Wrench },
    { label: 'Emergency Alerts', to: '/supervisor/emergencies', icon: ShieldAlert },
    { label: 'Driver Comms', to: '/supervisor/comms', icon: MessageSquare },
    { label: 'Notifications', to: '/supervisor/notifications', icon: Bell },
    { label: 'Reports & Audit', to: '/supervisor/reports', icon: FileBarChart2 },
  ],
  management: [
    { label: 'Overview', to: '/management', icon: LayoutDashboard, end: true },
    { label: 'Fleet Performance', to: '/management/fleet', icon: Bus },
    { label: 'Route Analytics', to: '/management/routes', icon: TrendingUp },
    { label: 'Occupancy Reports', to: '/management/occupancy', icon: Users },
    { label: 'Attendance Analytics', to: '/management/attendance', icon: CalendarCheck },
    { label: 'Incident Reports', to: '/management/incidents', icon: AlertTriangle },
    { label: 'Maintenance Reports', to: '/management/maintenance', icon: Wrench },
    { label: 'Transport Statistics', to: '/management/statistics', icon: BarChart3 },
  ],
};

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = PORTAL_NAV[user?.role] || [];
  const portalLabel = ROLE_LABELS[user?.role] || 'Portal';
  const currentNav =
    navItems.find((item) => (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to))) ||
    navItems[0];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const SidebarContent = ({ isMobile = false }) => (
    <div className="flex flex-col h-full bg-[#FFFDF8] border-r border-[#DEDCD3]">
      <div className="h-16 px-4 flex items-center justify-between border-b border-[#EAE8E0] shrink-0">
        <BrandLogo compact={collapsed && !isMobile} />
        {isMobile && (
          <button onClick={() => setMobileOpen(false)} className="p-1.5 text-[#777C75] hover:bg-[#F0EEE6] rounded-[6px]">
            <X className="w-4.5 h-4.5" />
          </button>
        )}
      </div>

      {(!collapsed || isMobile) && (
        <div className="px-3 pt-3 pb-2 space-y-2">
          <AdityaLogoPlaceholder compact={false} />
          <div className="px-2.5 py-1.5 rounded-[5px] bg-[#F6F4EE] border border-[#EAE8E0]">
            <div className="text-[10px] uppercase tracking-[0.06em] font-semibold text-[#777C75]">Portal</div>
            <div className="text-[12px] font-medium text-[#344638] truncate">{portalLabel}</div>
          </div>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-3 py-1.5 space-y-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => isMobile && setMobileOpen(false)}
              title={collapsed && !isMobile ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-2.5 py-1.5 rounded-[6px] text-[12.5px] font-medium transition-colors ${
                  isActive ? 'bg-[#344638] text-[#FFFDF8]' : 'text-[#4C514B] hover:bg-[#EFECE3] hover:text-[#252923]'
                } ${collapsed && !isMobile ? 'justify-center px-0 py-2' : ''}`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#EAE8E0] shrink-0">
        {(!collapsed || isMobile) && (
          <div className="px-2 py-1 mb-1.5">
            <div className="text-[12.5px] font-medium text-[#252923] truncate">{user?.full_name}</div>
            <div className="text-[11px] font-mono text-[#777C75] truncate">
              {user?.student_code || user?.employee_code || user?.email}
            </div>
          </div>
        )}
        <button
          onClick={handleLogout}
          className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] text-[12.5px] font-medium text-[#773F45] hover:bg-[#F5ECEE] transition-colors ${
            collapsed && !isMobile ? 'justify-center px-0' : ''
          }`}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F4EE]">
      <aside className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] ${collapsed ? 'w-[68px]' : 'w-[248px]'}`}>
        <SidebarContent />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[268px] max-w-[85vw] h-full shadow-elevated">
            <SidebarContent isMobile />
          </div>
          <div className="flex-1 bg-[#252923]/40" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-[#FFFDF8] border-b border-[#DEDCD3] px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setMobileOpen(true)} className="lg:hidden p-1.5 rounded-[6px] text-[#4C514B] hover:bg-[#F0EEE6]">
              <Menu className="w-5 h-5" />
            </button>
            <button onClick={() => setCollapsed((c) => !c)} className="hidden lg:inline-flex p-1.5 rounded-[6px] text-[#777C75] hover:bg-[#F0EEE6]">
              {collapsed ? <PanelLeftOpen className="w-4.5 h-4.5" /> : <PanelLeftClose className="w-4.5 h-4.5" />}
            </button>
            <div className="flex items-center gap-1.5 text-[12.5px] min-w-0">
              <span className="hidden sm:inline text-[#777C75] truncate">{portalLabel}</span>
              <ChevronRight className="hidden sm:inline w-3.5 h-3.5 text-[#B4B1A5] shrink-0" />
              <span className="font-medium text-[#252923] truncate">{currentNav?.label || 'Dashboard'}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {user?.role === 'management' && (
              <span className="hidden md:inline-flex px-2 py-0.5 rounded-[4px] bg-[#E5EAE1] border border-[#CBD5C5] text-[#344638] text-[11px] font-medium">
                Read-Only Oversight
              </span>
            )}
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#F4EFE1] border border-[#DFD2B0] text-[#7F6836] text-[11px] font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-[#B59A61]" />
              Demo Mode
            </span>
            <div className="w-8 h-8 rounded-[6px] bg-[#E5EAE1] border border-[#CFD8CA] text-[#344638] font-mono text-[12px] font-semibold flex items-center justify-center">
              {(user?.full_name || 'U').split(' ').slice(0, 2).map((n) => n[0]).join('').toUpperCase()}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>

        <footer className="px-4 sm:px-6 lg:px-7 py-3 border-t border-[#E6E4DC] bg-[#F6F4EE] text-[11.5px] text-[#777C75] flex flex-wrap items-center justify-between gap-2">
          <span><strong>ADITYA UNIVERSITY</strong> · CampusRide — Moving your campus, intelligently.</span>
          <span className="font-mono">Supervisor Control Desk: +91 884 238 1100 · Emergency: +91 884 238 1199</span>
        </footer>
      </div>
    </div>
  );
}
