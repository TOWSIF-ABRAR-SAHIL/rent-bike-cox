"use client";
import { useState, useEffect, useCallback } from 'react';
import { X } from 'lucide-react';
import api from '@/api/axios';
import type { AnnouncementItem } from '@/types';
import { useToast } from './useToast';

const DISMISSED_KEY = 'rbc_dismissed_announcements';

export function AnnouncementBanner() {
  const { addToast } = useToast();
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  const fetchAnnouncements = useCallback(async () => {
    try {
      const res = await api.get<AnnouncementItem[]>('/announcements/active');
      const items = Array.isArray(res.data) ? res.data : [];
      const now = new Date();
      const active = items.filter(a => {
        if (!a.isActive) return false;
        if (a.schedule?.startDate && new Date(a.schedule.startDate) > now) return false;
        if (a.schedule?.endDate && new Date(a.schedule.endDate) < now) return false;
        if (dismissed.has(a._id)) return false;
        return true;
      });
      setAnnouncements(active);
    } catch {
      setAnnouncements([]);
    }
  }, [dismissed]);

  useEffect(() => {
    fetchAnnouncements();
  }, [fetchAnnouncements]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DISMISSED_KEY);
      if (raw) setDismissed(new Set(JSON.parse(raw)));
    } catch { /* ignore */ }
  }, []);

  const dismiss = (id: string) => {
    setDismissed(prev => {
      const next = new Set(prev);
      next.add(id);
      try { localStorage.setItem(DISMISSED_KEY, JSON.stringify([...next])); } catch { /* ignore */ }
      return next;
    });
  };

  if (announcements.length === 0) return null;

  const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
  const firstSegment = currentPath.split('/')[1] || 'all';

  return (
    <div className="flex flex-col gap-2 pointer-events-auto">
      {announcements.map(a => {
        const bg = a.style?.bgColor ?? '#f59e0b';
        const color = a.style?.textColor ?? '#000000';
        const border = a.style?.borderColor ?? 'transparent';
        const isBottom = a.position === 'bottom';
        const isDismissible = a.isDismissible ?? true;
        const pageMatch = !a.pages || a.pages.includes('all') || a.pages.includes(firstSegment);
        const audienceMatch = !a.audience || a.audience === 'all' || a.audience === 'guest';
        if (!pageMatch || !audienceMatch) return null;

        const baseClasses = 'fixed z-[200] left-1/2 -translate-x-1/2 w-full max-w-2xl px-4 pointer-events-auto glass rounded-xl border shadow-lg';
        const positionClasses = isBottom ? 'bottom-4' : 'top-4';

        return (
          <div
            key={a._id}
            className={`${baseClasses} ${positionClasses}`}
            style={{
              backgroundColor: bg,
              color,
              borderColor: border,
            }}
            role="alert"
            aria-label={a.title || ''}
          >
            <div className="flex items-start gap-3">
              {a.style?.icon && (
                <img src={a.style.icon} alt="" className="w-5 h-5 shrink-0 rounded-full" />
              )}
              <div className="flex-1 min-w-0">
                {a.title && (
                  <h3 className="font-semibold text-sm leading-tight" style={{ color }}>
                    {a.title}
                  </h3>
                )}
                <p className="text-sm leading-relaxed mt-1 opacity-95" style={{ color }}>
                  {a.message}
                </p>
              </div>
              {a.actions?.ctaText && (
                <button
                  onClick={e => {
                    e.stopPropagation();
                    const ctaUrl = a.actions?.ctaUrl;
                    if (ctaUrl) {
                      if (a.actions?.ctaNewTab) window.open(ctaUrl, '_blank');
                      else window.location.href = ctaUrl;
                    }
                  }}
                  className="ml-2 shrink-0 px-3 py-1.5 rounded text-xs font-bold transition-opacity hover:opacity-80"
                  style={{ backgroundColor: 'rgba(255,255,255,0.2)', color, border: `1px solid ${color}` }}
                >
                  {a.actions.ctaText}
                </button>
              )}
              {isDismissible && (
                <button
                  onClick={() => dismiss(a._id)}
                  className="shrink-0 p-1.5 rounded hover:bg-white/20 transition-colors"
                  style={{ color }}
                  aria-label="Dismiss"
                >
                  <X size={14} strokeWidth={2} />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default AnnouncementBanner;
