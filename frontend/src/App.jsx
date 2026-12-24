import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, ROLE_HOME, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/ui/Toast';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { LoadingState } from './components/ui/States';

// Student Portal
import { StudentDashboard } from './pages/student/StudentDashboard';
import { StudentMyBus, StudentMyRoute } from './pages/student/StudentBusAndRoute';
import { StudentSeatAllocation } from './pages/student/StudentSeatAllocation';
import {
  StudentAttendance,
  StudentEmergency,
  StudentNotifications,
  StudentProfile,
  StudentReportProblem,
} from './pages/student/StudentExtras';

// Driver Portal
import { DriverDashboard } from './pages/driver/DriverDashboard';
import { DriverQRScanner } from './pages/driver/DriverQRScanner';
import { DriverSafeRoute } from './pages/driver/DriverSafeRoute';
import {
  DriverBreakdown,
  DriverDelay,
  DriverEmergency,
  DriverMyBus,
  DriverMyRoute,
  DriverOccupancy,
  DriverProfile,
  DriverStudents,
  DriverTrips,
} from './pages/driver/DriverViews';

// Bus Supervisor Portal (replaces Transport Admin)
import { SupervisorDashboard } from './pages/supervisor/SupervisorDashboard';
import { SupervisorFleetMap } from './pages/supervisor/SupervisorFleetMap';
import {
  SupervisorAllocations,
  SupervisorBoarding,
  SupervisorBuses,
  SupervisorOccupancy,
  SupervisorRoutes,
  SupervisorTrips,
} from './pages/supervisor/SupervisorOperations';
import {
  SupervisorBreakdowns,
  SupervisorComms,
  SupervisorDeviations,
  SupervisorEmergencies,
  SupervisorNotifications,
  SupervisorReports,
  SupervisorUnexpectedStops,
} from './pages/supervisor/SupervisorIncidents';
import { SupervisorRecovery, SupervisorSafeRoutes } from './pages/supervisor/SupervisorRecoveryAndRoutes';
import { SupervisorStudents } from './pages/supervisor/SupervisorStudents';
import { SupervisorIncidentsUnified } from './pages/supervisor/SupervisorIncidentsUnified';
import { SupervisorAnalytics } from './pages/supervisor/SupervisorAnalytics';
import { SupervisorSettings } from './pages/supervisor/SupervisorSettings';

// College Management Portal (Read-Only)
import {
  ManagementAttendance,
  ManagementFleet,
  ManagementIncidents,
  ManagementMaintenance,
  ManagementOccupancy,
  ManagementOverview,
  ManagementRoutes,
  ManagementStatistics,
} from './pages/management/ManagementPortal';

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F4EE] flex items-center justify-center p-6">
        <div className="w-full max-w-sm"><LoadingState label="Verifying Aditya University session…" /></div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={ROLE_HOME[user.role] || '/login'} replace />;
  }
  return children;
}

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={ROLE_HOME[user.role] || '/login'} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<RootRedirect />} />

            {/* Student */}
            <Route path="/student" element={<ProtectedRoute allowedRoles={['student']}><Layout /></ProtectedRoute>}>
              <Route index element={<StudentDashboard />} />
              <Route path="my-bus" element={<StudentMyBus />} />
              <Route path="my-route" element={<StudentMyRoute />} />
              <Route path="allocation" element={<StudentSeatAllocation />} />
              <Route path="attendance" element={<StudentAttendance />} />
              <Route path="notifications" element={<StudentNotifications />} />
              <Route path="report" element={<StudentReportProblem />} />
              <Route path="emergency" element={<StudentEmergency />} />
              <Route path="profile" element={<StudentProfile />} />
            </Route>

            {/* Driver */}
            <Route path="/driver" element={<ProtectedRoute allowedRoles={['driver']}><Layout /></ProtectedRoute>}>
              <Route index element={<DriverDashboard />} />
              <Route path="my-bus" element={<DriverMyBus />} />
              <Route path="my-route" element={<DriverMyRoute />} />
              <Route path="safe-route" element={<DriverSafeRoute />} />
              <Route path="scanner" element={<DriverQRScanner />} />
              <Route path="occupancy" element={<DriverOccupancy />} />
              <Route path="trips" element={<DriverTrips />} />
              <Route path="students" element={<DriverStudents />} />
              <Route path="breakdown" element={<DriverBreakdown />} />
              <Route path="delay" element={<DriverDelay />} />
              <Route path="emergency" element={<DriverEmergency />} />
              <Route path="profile" element={<DriverProfile />} />
            </Route>

            {/* Bus Supervisor — Central Control Portal */}
            <Route path="/supervisor" element={<ProtectedRoute allowedRoles={['supervisor']}><Layout /></ProtectedRoute>}>
              <Route index element={<SupervisorDashboard />} />
              <Route path="map" element={<SupervisorFleetMap />} />
              <Route path="buses" element={<SupervisorBuses />} />
              <Route path="occupancy" element={<SupervisorOccupancy />} />
              <Route path="trips" element={<SupervisorTrips />} />
              <Route path="routes" element={<SupervisorRoutes />} />
              <Route path="students" element={<SupervisorStudents />} />
              <Route path="incidents" element={<SupervisorIncidentsUnified />} />
              <Route path="analytics" element={<SupervisorAnalytics />} />
              <Route path="settings" element={<SupervisorSettings />} />
              <Route path="safe-routes" element={<SupervisorSafeRoutes />} />
              <Route path="recovery" element={<SupervisorRecovery />} />
              <Route path="allocations" element={<SupervisorAllocations />} />
              <Route path="boarding" element={<SupervisorBoarding />} />
              <Route path="unexpected-stops" element={<SupervisorUnexpectedStops />} />
              <Route path="deviations" element={<SupervisorDeviations />} />
              <Route path="breakdowns" element={<SupervisorBreakdowns />} />
              <Route path="emergencies" element={<SupervisorEmergencies />} />
              <Route path="comms" element={<SupervisorComms />} />
              <Route path="notifications" element={<SupervisorNotifications />} />
              <Route path="reports" element={<SupervisorReports />} />
            </Route>

            {/* College Management (Read-Only Oversight) */}
            <Route path="/management" element={<ProtectedRoute allowedRoles={['management']}><Layout /></ProtectedRoute>}>
              <Route index element={<ManagementOverview />} />
              <Route path="fleet" element={<ManagementFleet />} />
              <Route path="routes" element={<ManagementRoutes />} />
              <Route path="occupancy" element={<ManagementOccupancy />} />
              <Route path="attendance" element={<ManagementAttendance />} />
              <Route path="incidents" element={<ManagementIncidents />} />
              <Route path="maintenance" element={<ManagementMaintenance />} />
              <Route path="statistics" element={<ManagementStatistics />} />
            </Route>

            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
