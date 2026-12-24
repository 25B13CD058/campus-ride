import React from 'react';

const VARIANTS = {
  primary: 'bg-[#344638] text-[#FFFDF8] border border-[#344638] hover:bg-[#29382C] disabled:bg-[#9BA39B] disabled:border-[#9BA39B]',
  secondary: 'bg-[#FFFDF8] text-[#252923] border border-[#DEDCD3] hover:bg-[#F6F4EE] hover:border-[#C7C4B8]',
  sage: 'bg-[#E5EAE1] text-[#344638] border border-[#CFD8CA] hover:bg-[#D8E0D3]',
  danger: 'bg-[#773F45] text-[#FFFDF8] border border-[#773F45] hover:bg-[#623338]',
  dangerOutline: 'bg-[#FFFDF8] text-[#A34747] border border-[#DFC0C0] hover:bg-[#FBF3F3]',
  ghost: 'bg-transparent text-[#252923] border border-transparent hover:bg-[#EDEBE2]',
};

const SIZES = {
  xs: 'px-2.5 py-1 text-[12px] gap-1.5',
  sm: 'px-3 py-1.5 text-[13px] gap-1.5',
  md: 'px-4 py-2 text-[13px] gap-2',
  lg: 'px-5 py-2.5 text-[14px] gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  loading = false,
  disabled = false,
  children,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-medium rounded-[6px] transition-colors focus:outline-none focus:ring-2 focus:ring-[#344638]/25 disabled:cursor-not-allowed whitespace-nowrap ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading && (
        <span className="inline-block w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
      )}
      {children}
    </button>
  );
}
