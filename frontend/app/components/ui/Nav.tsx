import React from 'react';

export function Sidebar({ children }: { children?: React.ReactNode }) {
  return <div className="w-64 bg-slate-50 p-4 border-r h-screen">{children}</div>;
}

export function MobileNav() {
  return null; 
}