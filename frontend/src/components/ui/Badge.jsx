import React from 'react';

const TONES = {
  neutral: 'bg-[#F0EEE6] text-[#4C514B] border-[#DEDCD3]',
  sage: 'bg-[#E5EAE1] text-[#344638] border-[#CBD5C5]',
  success: 'bg-[#E6EFE8] text-[#376142] border-[#C4DAC9]',
  warning: 'bg-[#F7EFE0] text-[#8F6B24] border-[#E4D1A9]',
  error: 'bg-[#F7E8E8] text-[#8C3737] border-[#E2C2C2]',
  burgundy: 'bg-[#773F45] text-[#FFFDF8] border-[#773F45]',
  gold: 'bg-[#F4EFE1] text-[#7F6836] border-[#DFD2B0]',
  olive: 'bg-[#344638] text-[#FFFDF8] border-[#344638]',
};

const STATUS_MAP = {
  active: 'success',
  present: 'success',
  completed: 'success',
  resolved: 'success',
  paid: 'success',
  available: 'sage',
  on_duty: 'olive',
  in_progress: 'olive',
  normal: 'neutral',
  reserve: 'neutral',
  scheduled: 'neutral',
  pending: 'warning',
  late: 'warning',
  delayed: 'warning',
  maintenance: 'warning',
  advisory: 'warning',
  on_leave: 'warning',
  investigating: 'warning',
  medium: 'warning',
  low: 'neutral',
  high: 'error',
  absent: 'error',
  out_of_service: 'error',
  suspended: 'error',
  cancelled: 'error',
  dismissed: 'neutral',
  open: 'error',
  critical: 'burgundy',
  urgent: 'burgundy',
  sos: 'burgundy',
};

export function Badge({ children, tone, status, className = '' }) {
  const resolvedTone = tone || (status ? STATUS_MAP[String(status).toLowerCase()] : 'neutral') || 'neutral';
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11.5px] font-medium rounded-[4px] border whitespace-nowrap ${TONES[resolvedTone] || TONES.neutral} ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }) {
  const label = String(status || 'unknown').replace(/_/g, ' ');
  return (
    <Badge status={status} className="capitalize">
      {label}
    </Badge>
  );
}
