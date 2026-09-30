import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useSidebar } from '../context/SidebarContext';
import { ShieldCheck, Menu } from 'lucide-react';
import NotificationPanel from './NotificationPanel';

export default function Navbar() {
  const { user, isChef, isITStaff, isITManager } = useAuth();
  const { toggle } = useSidebar();

  return (
    <header style={{
      height: '64px',
      backgroundColor: '#ffffff',
      borderBottom: '1px solid var(--border-light)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0 2rem',
      position: 'sticky',
      top: 0,
      zIndex: 40
    }}>
      {/* Mobile menu toggle */}
      <div>
        <button
          onClick={toggle}
          className="mobile-menu-toggle"
          aria-label="Ouvrir le menu"
          style={{
            background: 'none',
            border: '1px solid var(--border-light)',
            borderRadius: '8px',
            color: 'var(--text-main)',
            cursor: 'pointer',
            padding: '0.5rem',
            display: 'none',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Menu size={20} />
        </button>
      </div>

      {/* Header Profile Badge */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
        <NotificationPanel />

        <div style={{ height: '24px', width: '1px', backgroundColor: 'var(--border-light)' }} />

        {user && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div className="navbar-user-info" style={{ textAlign: 'right', lineHeight: '1.2' }}>
              <div style={{ fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-main)' }}>
                {user.prenom} {user.nom}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px', justifyContent: 'flex-end' }}>
                {isITManager ? (
                  <span style={{ color: 'var(--caar-orange)', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '2px' }}>
                    <ShieldCheck size={12} /> Admin DSI
                  </span>
                ) : isITStaff ? (
                  <span style={{ color: '#2563eb', fontWeight: '600' }}>Technicien IT</span>
                ) : isChef ? (
                  <span style={{ color: '#7c3aed', fontWeight: '600' }}>Chef de Service</span>
                ) : (
                  <span>{user.affectation_lib || 'Demandeur'}</span>
                )}
              </div>
            </div>

            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '50%',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-main)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: '700',
              fontSize: '0.9rem',
              border: '1px solid var(--border-light)'
            }}>
              {user.prenom ? user.prenom[0].toUpperCase() : 'U'}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
