import React, { useEffect, useRef } from 'react';
import { Bell, CheckCheck, Ticket, ShieldAlert, Wrench, CircleCheck, CircleX, Clock } from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';

const TYPE_CONFIG = {
  success: { color: '#16a34a', bg: '#f0fdf4', border: '#bbf7d0', Icon: CircleCheck },
  danger:  { color: '#dc2626', bg: '#fef2f2', border: '#fecaca', Icon: CircleX },
  warning: { color: '#d97706', bg: '#fffbeb', border: '#fde68a', Icon: ShieldAlert },
  info:    { color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe', Icon: Ticket },
  muted:   { color: '#64748b', bg: '#f8fafc', border: '#e2e8f0', Icon: CircleCheck },
};

function timeAgo(ts) {
  if (!ts) return '';
  const diff = (Date.now() - new Date(ts)) / 1000;
  if (diff < 60) return 'À l\'instant';
  if (diff < 3600) return `Il y a ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `Il y a ${Math.floor(diff / 3600)} h`;
  return `Il y a ${Math.floor(diff / 86400)} j`;
}

export default function NotificationPanel() {
  const { notifications, unreadCount, open, toggleOpen, closePanel } = useNotifications();
  const panelRef = useRef(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    function handleClick(e) {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        closePanel();
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open, closePanel]);

  return (
    <div ref={panelRef} style={{ position: 'relative' }}>
      {/* Bell Button */}
      <button
        onClick={toggleOpen}
        aria-label="Notifications"
        style={{
          background: open ? 'var(--bg-surface)' : 'none',
          border: open ? '1px solid var(--border-light)' : 'none',
          color: 'var(--text-secondary)',
          cursor: 'pointer',
          padding: '0.4rem',
          borderRadius: '50%',
          position: 'relative',
          transition: 'background 0.15s, color 0.15s',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
        title="Notifications"
      >
        <Bell
          size={18}
          style={{
            animation: unreadCount > 0 ? 'bell-shake 1.5s ease infinite' : 'none',
          }}
        />
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '2px',
              right: '2px',
              minWidth: '16px',
              height: '16px',
              backgroundColor: 'var(--caar-orange)',
              color: '#fff',
              borderRadius: '999px',
              fontSize: '0.6rem',
              fontWeight: '700',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 3px',
              lineHeight: 1,
              border: '1.5px solid #fff',
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown Panel */}
      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 10px)',
            right: 0,
            width: '360px',
            backgroundColor: '#fff',
            border: '1px solid var(--border-light)',
            borderRadius: '14px',
            boxShadow: '0 8px 32px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.06)',
            zIndex: 1000,
            overflow: 'hidden',
            animation: 'notif-panel-in 0.18s cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: '1rem 1.25rem 0.75rem',
              borderBottom: '1px solid var(--border-light)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Bell size={15} style={{ color: 'var(--caar-orange)' }} />
              <span style={{ fontWeight: '700', fontSize: '0.95rem', color: 'var(--text-main)' }}>
                Notifications
              </span>
              {unreadCount > 0 && (
                <span
                  style={{
                    backgroundColor: 'var(--caar-orange)',
                    color: '#fff',
                    borderRadius: '999px',
                    fontSize: '0.65rem',
                    fontWeight: '700',
                    padding: '1px 7px',
                  }}
                >
                  {unreadCount} nouvelles
                </span>
              )}
            </div>
          </div>

          {/* List */}
          <div style={{ maxHeight: '420px', overflowY: 'auto' }}>
            {notifications.length === 0 ? (
              <div
                style={{
                  padding: '3rem 1rem',
                  textAlign: 'center',
                  color: 'var(--text-muted)',
                  fontSize: '0.875rem',
                }}
              >
                <Bell size={32} style={{ marginBottom: '0.75rem', opacity: 0.3 }} />
                <div>Aucune notification pour le moment.</div>
              </div>
            ) : (
              notifications.map((n) => {
                const cfg = TYPE_CONFIG[n.type] ?? TYPE_CONFIG.info;
                const { Icon } = cfg;
                return (
                  <div
                    key={n.id}
                    style={{
                      display: 'flex',
                      gap: '0.75rem',
                      padding: '0.9rem 1.25rem',
                      borderBottom: '1px solid #f1f5f9',
                      backgroundColor: '#fff',
                      transition: 'background 0.12s',
                      cursor: 'default',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#f8fafc'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#fff'; }}
                  >
                    {/* Icon */}
                    <div
                      style={{
                        flexShrink: 0,
                        width: '34px',
                        height: '34px',
                        borderRadius: '50%',
                        backgroundColor: cfg.bg,
                        border: `1px solid ${cfg.border}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginTop: '1px',
                      }}
                    >
                      <Icon size={15} style={{ color: cfg.color }} />
                    </div>

                    {/* Content */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: '600',
                          fontSize: '0.825rem',
                          color: 'var(--text-main)',
                          marginBottom: '2px',
                        }}
                      >
                        {n.title}
                      </div>
                      <div
                        style={{
                          fontSize: '0.775rem',
                          color: 'var(--text-secondary)',
                          lineHeight: '1.4',
                          marginBottom: '4px',
                        }}
                      >
                        {n.message}
                      </div>
                      <div
                        style={{
                          fontSize: '0.7rem',
                          color: 'var(--text-muted)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '3px',
                        }}
                      >
                        <Clock size={10} />
                        {timeAgo(n.timestamp)}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          {notifications.length > 0 && (
            <div
              style={{
                padding: '0.65rem 1.25rem',
                borderTop: '1px solid var(--border-light)',
                textAlign: 'center',
                fontSize: '0.775rem',
                color: 'var(--text-muted)',
              }}
            >
              {notifications.length} notification{notifications.length > 1 ? 's' : ''} au total
            </div>
          )}
        </div>
      )}

      {/* Keyframe animations injected once */}
      <style>{`
        @keyframes bell-shake {
          0%, 100% { transform: rotate(0deg); }
          10% { transform: rotate(-12deg); }
          20% { transform: rotate(12deg); }
          30% { transform: rotate(-8deg); }
          40% { transform: rotate(8deg); }
          50% { transform: rotate(0deg); }
        }
        @keyframes notif-panel-in {
          from { opacity: 0; transform: translateY(-6px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>
    </div>
  );
}
