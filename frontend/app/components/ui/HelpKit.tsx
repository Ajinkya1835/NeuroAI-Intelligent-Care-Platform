import React from 'react';

// Simple placeholders so the website can load
export function HelpDrawer({ children, open }: { children?: React.ReactNode; open?: boolean }) {
  if (!open) return null;
  return <div className="fixed right-0 top-0 h-full w-64 bg-white border-l p-4 shadow-lg">{children}</div>;
}

export function PageTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="text-2xl font-bold mb-4">{children}</h1>;
}

export function WelcomeTour() {
  return null; // Does nothing for now
}

export function HelpTip({ text }: { text: string }) {
  return <span className="text-xs text-slate-500 ml-2">({text})</span>;
}