import React from 'react';

export function Card({ children, className = '', padding = 'p-5' }) {
  return (
    <div
      className={`bg-[#FFFDF8] border border-[#DEDCD3] rounded-[8px] shadow-[0_1px_2px_rgba(37,41,35,0.04)] ${padding} ${className}`}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, className = '' }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#EAE8E0] ${className}`}>
      <div>
        <h3 className="text-[15px] font-semibold text-[#252923] tracking-tight">{title}</h3>
        {subtitle && <p className="text-[12.5px] text-[#777C75] mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </div>
  );
}
