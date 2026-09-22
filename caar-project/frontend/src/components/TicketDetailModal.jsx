import React from 'react';
import TicketBadge from './TicketBadge';
import { X, Laptop, User, Wrench, Calendar } from 'lucide-react';

function formatDateTime(value) {
  if (!value) return null;
  return new Date(value).toLocaleString('fr-FR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function DetailRow({ icon: Icon, label, value }) {
  if (!value) return null;
  return (
    <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start' }}>
      <Icon size={16} style={{ color: 'var(--text-muted)', marginTop: '2px', flexShrink: 0 }} />
      <div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>{label}</div>
        <div style={{ fontSize: '0.9rem', color: 'var(--text-main)', fontWeight: '500' }}>{value}</div>
      </div>
    </div>
  );
}

export default function TicketDetailModal({ isOpen, ticket, onClose }) {
  if (!isOpen || !ticket) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: '620px' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-light)', paddingBottom: '0.85rem' }}>
          <div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ color: 'var(--caar-orange)' }}>#{ticket.id}</span> Détail de l'intervention
            </h3>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
            <X size={20} />
          </button>
        </div>

        <div style={{ marginBottom: '1.25rem' }}>
          <TicketBadge status={ticket.statut_ticket} displayLabel={ticket.statut_display} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
          <DetailRow icon={User} label="Demandeur" value={ticket.demandeur_nom || `Employé (${ticket.demandeur})`} />
          <DetailRow icon={Laptop} label="Équipement" value={ticket.equipement || 'Aucun'} />
          <DetailRow icon={Wrench} label="Technicien IT" value={ticket.intervenant_nom || 'Non assigné'} />
          <DetailRow icon={Calendar} label="Date de la demande" value={formatDateTime(ticket.date_demande)} />
        </div>

        <div style={{ marginBottom: '1.25rem' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '0.4rem' }}>
            Description du problème
          </div>
          <div style={{
            fontSize: '0.925rem',
            color: 'var(--text-main)',
            lineHeight: '1.6',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            backgroundColor: 'var(--bg-surface)',
            borderRadius: '10px',
            padding: '0.9rem 1rem',
          }}>
            {ticket.description}
          </div>
        </div>

        {ticket.commentaire_chef && (
          <div style={{ marginBottom: '1.25rem' }}>
            <div style={{ fontSize: '0.75rem', color: '#dc2626', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '0.4rem' }}>
              Note du chef {ticket.statut_ticket === 'rejete_chef' ? '(rejet)' : ''}
            </div>
            <div style={{
              fontSize: '0.9rem', color: '#991b1b', lineHeight: '1.6', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
              backgroundColor: '#fef2f2', border: '1px solid #fca5a5', borderRadius: '10px', padding: '0.9rem 1rem',
            }}>
              {ticket.commentaire_chef}
            </div>
          </div>
        )}

        {ticket.rapport_final && (
          <div style={{ marginBottom: '0.5rem' }}>
            <div style={{ fontSize: '0.75rem', color: '#16a34a', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '0.4rem' }}>
              Rapport d'intervention
            </div>
            <div style={{
              fontSize: '0.9rem', color: '#14532d', lineHeight: '1.6', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
              backgroundColor: '#f0fdf4', border: '1px solid #86efac', borderRadius: '10px', padding: '0.9rem 1rem',
            }}>
              {ticket.rapport_final}
            </div>
          </div>
        )}

        <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border-light)' }}>
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
