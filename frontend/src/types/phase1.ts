export type UserRole = 'student' | 'driver' | 'supervisor' | 'management';

export interface VehicleOccupancy {
  vehicle_id: number;
  vehicle_code: string;
  registration_number: string;
  total_seats: number;
  occupied_seats: number;
  boarded_via_scan?: number;
  reserved_seats: number;
  available_seats: number;
  pending_boarding_requests?: number;
  occupancy_pct: number;
  occupancy_status: 'available' | 'nearly_full' | 'full' | 'out_of_service';
  vehicle_status?: string;
}

export interface GpsFreshness {
  gps_state: 'live' | 'stale' | 'offline';
  is_live: boolean;
  age_seconds: number | null;
  label: string;
}

export interface FleetVehicleItem {
  id: number;
  vehicle_code: string;
  registration_number: string;
  model: string;
  fuel_type: string;
  status: string;
  driver_id?: number | null;
  driver_name: string;
  driver_phone?: string | null;
  driver_code?: string | null;
  route_id?: number | null;
  route_code: string;
  route_name: string;
  stops?: Array<{
    id: number;
    name: string;
    latitude: number;
    longitude: number;
    sequence_order: number;
  }>;
  latitude: number | null;
  longitude: number | null;
  speed_kmh: number | null;
  last_location_at: string | null;
  gps_source?: string | null;
  gps_freshness: GpsFreshness;
  occupancy: VehicleOccupancy;
  odometer_km?: number;
  monthly_operating_cost?: number;
  trip?: {
    id: number;
    trip_code: string;
    status: string;
    delay_minutes: number;
    current_stop_name: string;
    notes?: string | null;
  } | null;
  active_incidents: number;
  active_emergencies: number;
  is_demo?: boolean;
}

export interface SupervisorPhase1Metrics {
  totalBuses: number;
  activeBuses: number;
  totalStudents: number;
  occupiedSeats: number;
  availableSeats: number;
  delayedBuses: number;
}

export interface Phase1AlertItem {
  id: string;
  rawId?: number;
  source: 'incident' | 'disruption' | 'capacity';
  category: 'congestion' | 'unexpected_stop' | 'full_bus' | 'breakdown' | 'route_deviation' | 'other';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  subtitle: string;
  vehicleReg?: string;
  status: string;
  timestamp?: string;
}

export interface SupervisorStudentRow {
  id: number;
  student_code: string;
  full_name: string;
  department: string;
  qr_token: string;
  pass_status: string;
  vehicle_reg: string | null;
  route_code: string | null;
  pickup_stop: string | null;
}

export interface RoadDisruptionItem {
  id: number;
  disruption_code: string;
  route_code: string;
  disruption_type: string;
  severity: string;
  segment_name: string;
  description: string;
  estimated_delay_min: number;
  blocks_heavy_buses: boolean;
  safety_verified: boolean;
  data_source: string;
  status: string;
  created_at: string;
}
