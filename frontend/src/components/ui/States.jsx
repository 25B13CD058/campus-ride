import React from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Inbox } from 'lucide-react';
import { Button } from './Button';

export function PageHeader({ title, subtitle, actions, badge }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div>
        <div className="flex items-center gap-2.5">
          <h1 className="font-serif text-[26px] font-semibold text-[#252923] leading-tight">{title}</h1>
          {badge}
        </div>
        {subtitle && <p className="text-[13.5px] text-[#777C75] mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, sub, icon: Icon, accent = 'olive' }) {
  const accentColor = {
    olive: 'text-[#344638] bg-[#E5EAE1] border-[#CFD8CA]',
    gold: 'text-[#7F6836] bg-[#F4EFE1] border-[#DFD2B0]',
    burgundy: 'text-[#773F45] bg-[#F5ECEE] border-[#DEC6C9]',
    success: 'text-[#376142] bg-[#E6EFE8] border-[#C4DAC9]',
    neutral: 'text-[#4C514B] bg-[#F0EEE6] border-[#DEDCD3]',
  }[accent] || 'text-[#344638] bg-[#E5EAE1] border-[#CFD8CA]';

  return (
    <div className="bg-[#FFFDF8] border border-[#DEDCD3] rounded-[8px] p-4 shadow-[0_1px_2px_rgba(37,41,35,0.04)] flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-[12px] font-medium text-[#777C75] uppercase tracking-[0.04em]">{label}</div>
        <div className="font-mono text-[24px] font-semibold text-[#252923] mt-1.5 tabular-nums leading-none">
          {value}
        </div>
        {sub && <div className="text-[12px] text-[#777C75] mt-2">{sub}</div>}
      </div>
      {Icon && (
        <div className={`w-9 h-9 rounded-[6px] border flex items-center justify-center shrink-0 ${accentColor}`}>
          <Icon className="w-4 h-4" />
        </div>
      )}
    </div>
  );
}

export function LoadingState({ label = 'Loading institutional records…' }) {
  return (
    <div className="bg-[#FFFDF8] border border-[#DEDCD3] rounded-[8px] p-12 flex flex-col items-center justify-center text-center">
      <div className="w-6 h-6 border-2 border-[#344638] border-t-transparent rounded-full animate-spin mb-3" />
      <p className="text-[13.5px] text-[#777C75]">{label}</p>
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  return (
    <div className="bg-[#FBF3F3] border border-[#DFC0C0] rounded-[8px] p-4 flex flex-wrap items-center justify-between gap-3 text-[#8C3737]">
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-4.5 h-4.5 shrink-0 mt-0.5" />
        <div className="text-[13px]">{message}</div>
      </div>
      {onRetry && (
        <Button size="xs" variant="dangerOutline" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ title = 'No records found', description, action }) {
  return (
    <div className="bg-[#FFFDF8] border border-[#DEDCD3] border-dashed rounded-[8px] p-10 flex flex-col items-center justify-center text-center">
      <div className="w-10 h-10 rounded-[6px] bg-[#F0EEE6] border border-[#DEDCD3] flex items-center justify-center text-[#777C75] mb-3">
        <Inbox className="w-5 h-5" />
      </div>
      <h4 className="text-[14.5px] font-semibold text-[#252923]">{title}</h4>
      {description && <p className="text-[13px] text-[#777C75] mt-1 max-w-md">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Table({ columns, data, keyField = 'id', emptyTitle = 'No matching records', emptyDescription }) {
  if (!data || data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="overflow-x-auto border border-[#DEDCD3] rounded-[8px] bg-[#FFFDF8]">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="bg-[#F6F4EE] border-b border-[#DEDCD3]">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#5C615B] whitespace-nowrap ${col.className || ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#EAE8E0]">
          {data.map((row, idx) => (
            <tr key={row[keyField] ?? idx} className="hover:bg-[#FAF8F2] transition-colors">
              {columns.map((col) => (
                <td key={col.key} className={`px-4 py-3 text-[13px] text-[#252923] align-middle ${col.tdClassName || ''}`}>
                  {col.render ? col.render(row) : row[col.key] ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ page, pageSize, total, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize && page === 1) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 text-[12.5px] text-[#777C75]">
      <span className="font-mono tabular-nums">
        Showing {start}–{end} of {total}
      </span>
      <div className="flex items-center gap-1.5">
        <Button size="xs" variant="secondary" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          <ChevronLeft className="w-3.5 h-3.5" />
          Prev
        </Button>
        <span className="px-2 font-mono text-[#252923]">
          {page} / {totalPages}
        </span>
        <Button size="xs" variant="secondary" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
          Next
          <ChevronRight className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
}

export function DemoDataNote({ text = 'Demo institutional dataset active. Values shown are sample records for operational preview.' }) {
  return (
    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#F4EFE1] border border-[#DFD2B0] text-[#7F6836] text-[11.5px] font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-[#B59A61]" />
      <span>Demo Data</span>
      <span className="hidden sm:inline text-[#8D7A4E] font-normal">· {text}</span>
    </div>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', onConfirm, onCancel, loading, danger = true }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#252923]/45">
      <div className="w-full max-w-md bg-[#FFFDF8] border border-[#DEDCD3] rounded-[8px] shadow-[0_12px_32px_rgba(37,41,35,0.16)] p-6">
        <h3 className="font-serif text-[19px] font-semibold text-[#252923]">{title}</h3>
        <p className="text-[13.5px] text-[#5C615B] mt-2 leading-relaxed">{message}</p>
        <div className="flex items-center justify-end gap-2 mt-6">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} size="sm" loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
