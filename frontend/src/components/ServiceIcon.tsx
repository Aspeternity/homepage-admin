import React, { useEffect, useState } from 'react';
import { resolveHomepageIconUrl } from '@/lib/icons';

interface ServiceIconProps {
  icon?: string;
  name: string;
  abbr?: string;
  kind?: 'services' | 'bookmarks';
  size?: 'sm' | 'md' | 'lg';
}

export function ServiceIcon({ icon, name, abbr, kind = 'services', size = 'md' }: ServiceIconProps) {
  const url = resolveHomepageIconUrl(icon);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  const sizeClass =
    size === 'sm' ? 'w-7 h-7 text-[11px]' : size === 'lg' ? 'w-10 h-10 text-sm' : 'w-8 h-8 text-xs';
  const initials = (abbr || name || '?').trim().slice(0, 2).toUpperCase();

  if (url && !failed) {
    return (
      <span
        className={`${sizeClass} rounded-xl bg-slate-200/80 dark:bg-slate-700/60 border border-line flex items-center justify-center shrink-0 overflow-hidden p-1.5 shadow-xs`}
      >
        <img
          src={url}
          alt=""
          loading="lazy"
          className="w-full h-full object-contain"
          onError={() => setFailed(true)}
        />
      </span>
    );
  }

  return (
    <span
      className={`${sizeClass} rounded-lg flex items-center justify-center shrink-0 font-semibold border ${
        kind === 'bookmarks'
          ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
          : 'bg-accent-soft text-accent border-accent/20'
      }`}
    >
      {initials}
    </span>
  );
}
