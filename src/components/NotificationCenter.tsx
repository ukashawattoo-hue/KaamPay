import React, { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, CheckCheck, X } from 'lucide-react';
import { markNotificationRead } from '../lib/marketplaceService';
import { formatTimestamp } from '../lib/firebase';
import type { AppNotification, OperatingMode } from '../types/kaampay';

interface NotificationCenterProps {
  notifications: AppNotification[];
  onNavigate: (mode: OperatingMode | undefined, tab: string | undefined, refId?: string) => void;
}

export function NotificationCenter({ notifications, onNavigate }: NotificationCenterProps) {
  const [open, setOpen] = useState(false);
  const [pushStatus, setPushStatus] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'denied'
  );
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  useEffect(() => {
    if (!initializedRef.current) {
      notifications.forEach((n) => seenIdsRef.current.add(n.id));
      initializedRef.current = true;
      return;
    }
    notifications.forEach((n) => {
      if (!seenIdsRef.current.has(n.id)) {
        seenIdsRef.current.add(n.id);
        if (!n.isRead && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification(n.title, { body: n.body });
          } catch {
            // ignore push errors in sandboxed iframes
          }
        }
      }
    });
  }, [notifications]);

  const requestPushPermission = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const res = await Notification.requestPermission();
      setPushStatus(res);
    } catch {
      setPushStatus('denied');
    }
  };

  const handleNotificationClick = async (n: AppNotification) => {
    if (!n.isRead) {
      await markNotificationRead(n.id);
    }
    setOpen(false);
    onNavigate(n.targetMode, n.linkTab, n.referenceId);
  };

  const handleMarkAllRead = async () => {
    const unread = notifications.filter((n) => !n.isRead);
    await Promise.all(unread.map((n) => markNotificationRead(n.id)));
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative min-h-[40px] min-w-[40px] px-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer"
        aria-label="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="font-mono-num text-xs font-bold text-emerald-700">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-80 sm:w-96 max-h-[75vh] bg-white border border-slate-200 rounded-2xl shadow-lg z-50 flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Notifications</h3>
                <p className="text-xs text-slate-500">{unreadCount} unread</p>
              </div>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Mark read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {typeof Notification !== 'undefined' && pushStatus === 'default' && (
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-600">Enable browser push alerts?</span>
                <button
                  type="button"
                  onClick={requestPushPermission}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-medium cursor-pointer shrink-0"
                >
                  <BellRing className="w-3 h-3" />
                  Enable
                </button>
              </div>
            )}

            <div className="overflow-y-auto divide-y divide-slate-100">
              {notifications.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No notifications yet. Activity on quotations, hiring, and chat appears here.
                </div>
              ) : (
                notifications.slice(0, 30).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => handleNotificationClick(n)}
                    className={`w-full text-left p-4 hover:bg-slate-50 transition-colors cursor-pointer ${
                      !n.isRead ? 'bg-emerald-50/40' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-semibold ${!n.isRead ? 'text-emerald-900' : 'text-slate-800'}`}>
                        {n.title}
                      </span>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {formatTimestamp(n.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">{n.body}</p>
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
