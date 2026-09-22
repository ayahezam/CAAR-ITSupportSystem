import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSidebar } from '../context/SidebarContext';
import companyLogo from '../assets/OIP.jfif';
import heroLogo from '../assets/hero.png';
import {
  LayoutDashboard, Box, Building2, History, LogOut, X
} from 'lucide-react';

export default function Sidebar() {
  const { user, isChef, isITStaff, isITManager, logout } = useAuth();
  const { isOpen, close } = useSidebar();
  const location = useLocation();

  // Close the mobile drawer whenever the route changes (link click).
  React.useEffect(() => {
    close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  return (
    <>
      {/* Mobile backdrop -- only visible below the md breakpoint via CSS */}
      <div className={`sidebar-backdrop ${isOpen ? 'open' : ''}`} onClick={close} />
      <aside className={`app-sidebar ${isOpen ? 'open' : ''}`} style={{
      width: '260px',
      backgroundColor: 'var(--bg-sidebar)',
      color: 'var(--text-sidebar)',
      display: 'flex',
      flexDirection: 'column',
      flexShrink: 0,
      borderRight: '1px solid #1e293b',
      minHeight: '100vh',
      position: 'sticky',
      top: 0
    }}>
      {/* Brand Header with Company Logo */}
      <div style={{
        padding: '1.25rem',
        borderBottom: '1px solid #1e293b',
        display: 'flex',
        alignItems: 'center',
        gap: '0.85rem',
        backgroundColor: '#090d16'
      }}>
        <img
          src={companyLogo || heroLogo}
          alt="CAAR Logo"
          style={{
            height: '42px',
            width: 'auto',
            maxHeight: '42px',
            objectFit: 'contain',
            borderRadius: '6px',
            backgroundColor: '#ffffff',
            padding: '3px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.3)'
          }}
          onError={(e) => {
            e.target.onerror = null;
            e.target.src = heroLogo;
          }}
        />
        <div>
          <div style={{ fontSize: '1.1rem', fontWeight: '800', color: '#ffffff', letterSpacing: '-0.02em', lineHeight: '1.2' }}>
            CAAR <span style={{ color: 'var(--caar-orange)' }}>IT Desk</span>
          </div>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            Système d'Interventions
          </div>
        </div>
        <button
          onClick={close}
          className="sidebar-close-btn"
          aria-label="Fermer le menu"
          style={{
            marginLeft: 'auto',
            background: 'none',
            border: 'none',
            color: '#94a3b8',
            cursor: 'pointer',
            padding: '0.4rem',
          }}
        >
          <X size={20} />
        </button>
      </div>

      {/* User Info Card */}
      {user && (
        <div style={{
          padding: '0.85rem 1rem',
          backgroundColor: '#1e293b',
          margin: '1rem 0.85rem 0.5rem',
          borderRadius: '10px',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem'
        }}>
          <div style={{
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            backgroundColor: 'var(--caar-orange)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: '600',
            fontSize: '0.9rem'
          }}>
            {user.prenom ? user.prenom[0].toUpperCase() : 'U'}
          </div>
          <div style={{ overflow: 'hidden' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: '600', color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user.prenom} {user.nom}
            </div>
            <div style={{ fontSize: '0.725rem', color: '#94a3b8' }}>
              {isITManager ? 'Administrateur DSI' : isITStaff ? 'Technicien IT' : isChef ? 'Chef de Service' : (user.affectation_lib || 'Demandeur')}
            </div>
          </div>
        </div>
      )}

      {/* Navigation Links */}
      <nav style={{ flex: 1, padding: '1rem 0.75rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
        <div style={{ fontSize: '0.725rem', fontWeight: '700', textTransform: 'uppercase', color: '#64748b', padding: '0.5rem 0.75rem', letterSpacing: '0.05em' }}>
          Menu Principal
        </div>

        <NavLink
          to="/"
          end
          style={({ isActive }) => ({
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            padding: '0.65rem 0.85rem',
            borderRadius: '8px',
            textDecoration: 'none',
            fontSize: '0.875rem',
            fontWeight: '500',
            color: isActive ? '#ffffff' : '#cbd5e1',
            backgroundColor: isActive ? 'var(--caar-orange)' : 'transparent',
            transition: 'all 0.15s ease'
          })}
        >
          <LayoutDashboard size={18} /> Tableau de Bord
        </NavLink>

        {(isITStaff || isITManager) && (
          <>
            <div style={{ fontSize: '0.725rem', fontWeight: '700', textTransform: 'uppercase', color: '#64748b', padding: '1rem 0.75rem 0.5rem', letterSpacing: '0.05em' }}>
              Administration DSI
            </div>

            <NavLink
              to="/inventory"
              style={({ isActive }) => ({
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.65rem 0.85rem',
                borderRadius: '8px',
                textDecoration: 'none',
                fontSize: '0.875rem',
                fontWeight: '500',
                color: isActive ? '#ffffff' : '#cbd5e1',
                backgroundColor: isActive ? 'var(--caar-orange)' : 'transparent',
                transition: 'all 0.15s ease'
              })}
            >
              <Box size={18} /> Parc IT (Inventaire)
            </NavLink>

            <NavLink
              to="/history"
              style={({ isActive }) => ({
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.65rem 0.85rem',
                borderRadius: '8px',
                textDecoration: 'none',
                fontSize: '0.875rem',
                fontWeight: '500',
                color: isActive ? '#ffffff' : '#cbd5e1',
                backgroundColor: isActive ? 'var(--caar-orange)' : 'transparent',
                transition: 'all 0.15s ease'
              })}
            >
              <History size={18} /> Historique &amp; Traçabilité
            </NavLink>
          </>
        )}

        {isITManager && (
          <NavLink
            to="/org-structure"
            style={({ isActive }) => ({
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              padding: '0.65rem 0.85rem',
              borderRadius: '8px',
              textDecoration: 'none',
              fontSize: '0.875rem',
              fontWeight: '500',
              color: isActive ? '#ffffff' : '#cbd5e1',
              backgroundColor: isActive ? 'var(--caar-orange)' : 'transparent',
              transition: 'all 0.15s ease'
            })}
          >
            <Building2 size={18} /> Structure Organisationnelle
          </NavLink>
        )}
      </nav>

      {/* Logout Button */}
      <div style={{ padding: '1rem', borderTop: '1px solid #1e293b' }}>
        <button
          onClick={logout}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
            padding: '0.65rem',
            borderRadius: '8px',
            backgroundColor: '#1e293b',
            color: '#ef4444',
            border: 'none',
            fontSize: '0.85rem',
            fontWeight: '600',
            cursor: 'pointer',
            transition: 'background-color 0.2s'
          }}
        >
          <LogOut size={16} /> Déconnexion
        </button>
      </div>
      </aside>
    </>
  );
}
