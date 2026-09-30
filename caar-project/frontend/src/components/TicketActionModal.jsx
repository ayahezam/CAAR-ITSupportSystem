import React, { useState, useEffect } from 'react';
import { ticketsAPI, authAPI } from '../services/api';
import { X, CheckCircle, AlertCircle, UserPlus, FileText, Ban } from 'lucide-react';

export default function TicketActionModal({ isOpen, type, ticket, onClose, onSuccess }) {
  const [commentaire, setCommentaire] = useState('');
  const [intervenant, setIntervenant] = useState('');
  const [rapportFinal, setRapportFinal] = useState('');
  const [justification, setJustification] = useState('');
  const [techList, setTechList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOpen && type === 'assign') {
      loadTechnicians();
    }
  }, [isOpen, type]);

  const loadTechnicians = async () => {
    try {
      const res = await authAPI.getEmployees();
      const list = res.data.results || res.data || [];
      // Filter IT technicians (is_staff)
      const techs = list.filter((emp) => emp.is_staff);
      setTechList(techs);
    } catch (err) {
      console.error('Failed to load technicians', err);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!ticket) return;

    setLoading(true);
    setError(null);

    try {
      if (type === 'reject') {
        await ticketsAPI.rejectChef(ticket.id, commentaire);
      } else if (type === 'assign') {
        if (!intervenant) {
          setError('Veuillez sélectionner un technicien.');
          setLoading(false);
          return;
        }
        await ticketsAPI.assignTicket(ticket.id, intervenant);
      } else if (type === 'resolve') {
        await ticketsAPI.resolveTicket(ticket.id, rapportFinal);
      } else if (type === 'cancel') {
        if (!justification.trim()) {
          setError('Veuillez indiquer une justification.');
          setLoading(false);
          return;
        }
        await ticketsAPI.cancelTicket(ticket.id, justification);
      }
      onSuccess();
      onClose();
    } catch (err) {
      const msg = err.response?.data?.detail || err.response?.data?.commentaire?.[0] || 'Une erreur est survenue.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !ticket) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
          <h3 style={{ fontSize: '1.15rem', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {type === 'reject' && <AlertCircle style={{ color: '#dc2626' }} size={22} />}
            {type === 'assign' && <UserPlus style={{ color: '#7c3aed' }} size={22} />}
            {type === 'resolve' && <FileText style={{ color: '#16a34a' }} size={22} />}
            {type === 'cancel' && <Ban style={{ color: '#64748b' }} size={22} />}

            {type === 'reject' && `Rejeter le Ticket #${ticket.id}`}
            {type === 'assign' && `Assigner un Technicien (Ticket #${ticket.id})`}
            {type === 'resolve' && `Résoudre le Ticket #${ticket.id}`}
            {type === 'cancel' && `Annuler la demande #${ticket.id}`}
          </h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
            <X size={20} />
          </button>
        </div>

        {error && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.15)',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            color: '#f87171',
            padding: '0.75rem 1rem',
            borderRadius: '8px',
            fontSize: '0.875rem',
            marginBottom: '1rem'
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {type === 'reject' && (
            <div className="form-group">
              <label className="form-label">Motif du rejet (Optionnel)</label>
              <textarea
                className="form-textarea"
                rows={3}
                placeholder="Précisez pourquoi cette demande d'intervention est rejetée..."
                value={commentaire}
                onChange={(e) => setCommentaire(e.target.value)}
              />
            </div>
          )}

          {type === 'assign' && (
            <div className="form-group">
              <label className="form-label">Technicien Informatique *</label>
              <select
                className="form-select"
                value={intervenant}
                onChange={(e) => setIntervenant(e.target.value)}
                required
              >
                <option value="">-- Choisir un intervenant DSI --</option>
                {techList.map((tech) => (
                  <option key={tech.matricule} value={tech.matricule}>
                    {tech.prenom} {tech.nom} ({tech.matricule}) - {tech.poste_lib || 'DSI'}
                  </option>
                ))}
              </select>
            </div>
          )}

          {type === 'resolve' && (
            <div className="form-group">
              <label className="form-label">Rapport d'intervention final</label>
              <textarea
                className="form-textarea"
                rows={4}
                placeholder="Décrivez les actions correctives effectuées pour résoudre le problème..."
                value={rapportFinal}
                onChange={(e) => setRapportFinal(e.target.value)}
              />
            </div>
          )}

          {type === 'cancel' && (
            <div className="form-group">
              <label className="form-label">Justification de l'annulation *</label>
              <textarea
                className="form-textarea"
                rows={3}
                placeholder="Cette demande a déjà été traitée par un chef ou un technicien -- expliquez pourquoi vous l'annulez..."
                value={justification}
                onChange={(e) => setJustification(e.target.value)}
                required
              />
            </div>
          )}

          <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Annuler
            </button>
            <button
              type="submit"
              className={`btn ${type === 'reject' || type === 'cancel' ? 'btn-danger' : 'btn-primary'}`}
              disabled={loading}
            >
              {loading ? 'Validation...' : 'Confirmer l\'action'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
