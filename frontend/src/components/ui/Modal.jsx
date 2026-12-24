import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export function Modal({ open, onClose, title, subtitle, children, width = 'max-w-xl', footer }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#252923]/45"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`w-full ${width} bg-[#FFFDF8] border border-[#DEDCD3] rounded-[8px] shadow-[0_12px_32px_rgba(37,41,35,0.16)] flex flex-col max-h-[90vh]`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#EAE8E0]">
          <div>
            <h3 className="font-serif text-[20px] font-semibold text-[#252923] leading-snug">{title}</h3>
            {subtitle && <p className="text-[12.5px] text-[#777C75] mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-1 text-[#777C75] hover:text-[#252923] rounded-[4px] hover:bg-[#EFECE3]"
            aria-label="Close modal"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>
        <div className="px-6 py-5 overflow-y-auto">{children}</div>
        {footer && (
          <div className="px-6 py-3.5 border-t border-[#EAE8E0] bg-[#FAF8F2] rounded-b-[8px] flex items-center justify-end gap-2.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
