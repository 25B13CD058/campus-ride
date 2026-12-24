import React from 'react';

export function Input({ label, error, hint, className = '', ...props }) {
  return (
    <label className="block w-full">
      {label && (
        <span className="block text-[12.5px] font-medium text-[#252923] mb-1.5">
          {label}
          {props.required && <span className="text-[#A34747] ml-0.5">*</span>}
        </span>
      )}
      <input
        className={`w-full px-3 py-2 text-[13.5px] text-[#252923] bg-[#FFFDF8] border rounded-[6px] placeholder:text-[#9A9E98] focus:outline-none focus:ring-2 focus:ring-[#344638]/20 focus:border-[#344638] transition-colors ${error ? 'border-[#A34747]' : 'border-[#DEDCD3]'} ${className}`}
        {...props}
      />
      {error && <span className="block text-[12px] text-[#A34747] mt-1">{error}</span>}
      {!error && hint && <span className="block text-[11.5px] text-[#777C75] mt-1">{hint}</span>}
    </label>
  );
}

export function Select({ label, error, hint, children, className = '', ...props }) {
  return (
    <label className="block w-full">
      {label && (
        <span className="block text-[12.5px] font-medium text-[#252923] mb-1.5">
          {label}
          {props.required && <span className="text-[#A34747] ml-0.5">*</span>}
        </span>
      )}
      <select
        className={`w-full px-3 py-2 text-[13.5px] text-[#252923] bg-[#FFFDF8] border rounded-[6px] focus:outline-none focus:ring-2 focus:ring-[#344638]/20 focus:border-[#344638] transition-colors ${error ? 'border-[#A34747]' : 'border-[#DEDCD3]'} ${className}`}
        {...props}
      >
        {children}
      </select>
      {error && <span className="block text-[12px] text-[#A34747] mt-1">{error}</span>}
      {!error && hint && <span className="block text-[11.5px] text-[#777C75] mt-1">{hint}</span>}
    </label>
  );
}

export function Textarea({ label, error, hint, className = '', rows = 3, ...props }) {
  return (
    <label className="block w-full">
      {label && (
        <span className="block text-[12.5px] font-medium text-[#252923] mb-1.5">
          {label}
          {props.required && <span className="text-[#A34747] ml-0.5">*</span>}
        </span>
      )}
      <textarea
        rows={rows}
        className={`w-full px-3 py-2 text-[13.5px] text-[#252923] bg-[#FFFDF8] border rounded-[6px] placeholder:text-[#9A9E98] focus:outline-none focus:ring-2 focus:ring-[#344638]/20 focus:border-[#344638] transition-colors ${error ? 'border-[#A34747]' : 'border-[#DEDCD3]'} ${className}`}
        {...props}
      />
      {error && <span className="block text-[12px] text-[#A34747] mt-1">{error}</span>}
      {!error && hint && <span className="block text-[11.5px] text-[#777C75] mt-1">{hint}</span>}
    </label>
  );
}
