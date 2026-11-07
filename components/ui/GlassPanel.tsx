
import React from 'react';

interface GlassPanelProps {
  children: React.ReactNode;
  className?: string;
  title?: string;
}

export const GlassPanel: React.FC<GlassPanelProps> = ({ children, className = "", title }) => {
  return (
    <div className={`glass rounded-2xl p-6 overflow-hidden relative transition-all duration-300 ${className}`}>
      {title && (
        <h3 className="text-sm font-semibold uppercase tracking-widest text-slate-400 mb-4 border-b border-white/10 pb-2">
          {title}
        </h3>
      )}
      {children}
    </div>
  );
};
