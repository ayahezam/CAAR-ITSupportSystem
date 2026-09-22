import React, { useState, useEffect } from 'react';
import { ticketsAPI, inventoryAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { X, Send, AlertCircle, Laptop } from 'lucide-react';

export default function CreateTicketModal({ isOpen, onClose, onTicketCreated }) {
  const { user } = useAuth();
  const [description, setDescription] = useState('');
  const [equipement, setEquipement] = useState('');
  const [equipementsList, setEquipementsList] = useState([]);
  const [loading, setLoading] = useState(false);
  
  // Field errors for HTTP 400 responses
  const [fieldErrors, setFieldErrors] = useState({});
  const [nonFieldError, setNonFieldError] = useState(null);

  useEffect(() => {
    if (isOpen) {
      loadEquipements();
      setFieldErrors({});
      setNonFieldError(null);
    }
  }, [isOpen]);

  const loadEquipements = async () => {
    try {
      const res = await inventoryAPI.getEquipement();
      const all = res.data.results || res.data || [];
      // Filter equipment items matching user's affectation (agency/department)
      if (user?.affectation) {
        const agencyItems = all.filter(
          (eq) => eq.bureau && (eq.bureau.affectation === user.affectation || eq.affectation_lib === user.affectation_lib)
        );
        setEquipementsList(agencyItems.length > 0 ? agencyItems : all);
      } else {
        setEquipementsList(all);
      }
    } catch (err) {
      console.error('Failed to load agency equipment', err);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setNonFieldError(null);

    if (!description.trim()) {
      setFieldErrors({ description: ['La description du problème est obligatoire.'] });
      return;
    }

    setLoading(true);

    try {
      await ticketsAPI.createTicket({
        description,
        equipement: equipement || null,
      });
      setDescription('');
      setEquipement('');
      onTicketCreated();
      onClose();
    } catch (err) {
      if (err.response?.status === 400 && err.response?.data) {
        const data = err.response.data;
        const newFieldErrors = {};
        if (typeof data === 'object' && !Array.isArray(data)) {
          Object.keys(data).forEach((key) => {
            if (key === 'non_field_errors' || key === 'detail') {
              setNonFieldError(Array.isArray(data[key]) ? data[key][0] : data[key]);
            } else {
              newFieldErrors[key] = Array.isArray(data[key]) ? data[key] : [data[key]];
            }
          });
          setFieldErrors(newFieldErrors);
        } else {
          setNonFieldError('Erreur de validation lors de la création.');
        }
      } else {
        setNonFieldError(err.response?.data?.detail || 'Une erreur est survenue lors de la soumission.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-light)', paddingBottom: '0.85rem' }}>
          <h3 style={{ fontSize: '1.15rem', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Laptop style={{ color: 'var(--caar-orange)' }} size={20} /> Nouvelle Demande d'Intervention
          </h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
            <X size={20} />
          </button>
        </div>

        {nonFieldError && (
          <div style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #fca5a5',
            color: '#dc2626',
            padding: '0.75rem 1rem',
            borderRadius: '8px',
            fontSize: '0.85rem',
            marginBottom: '1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}>
            <AlertCircle size={18} /> {nonFieldError}
          </div>
        )}

        {/* Single-Column Segmented Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="form-group">
            <label className="form-label">Équipement de votre agence (Optionnel)</label>
            <select
              className={`form-select ${fieldErrors.equipement ? 'is-invalid' : ''}`}
              value={equipement}
              onChange={(e) => setEquipement(e.target.value)}
            >
              <option value="">-- Sélectionner un matériel de votre agence --</option>
              {equipementsList.map((eq) => (
                <option key={eq.num_inventaire} value={eq.num_inventaire}>
                  {eq.num_inventaire} - {eq.designation} ({eq.type_nom || 'Équipement'})
                </option>
              ))}
            </select>
            {fieldErrors.equipement && (
              <div className="invalid-feedback">{fieldErrors.equipement.join(' ')}</div>
            )}
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              Seuls les équipements de votre affectation ({user?.affectation_lib || 'Votre agence'}) apparaissent.
            </span>
          </div>

          <div className="form-group">
            <label className="form-label">Description du problème technique *</label>
            <textarea
              className={`form-textarea ${fieldErrors.description ? 'is-invalid' : ''}`}
              rows={4}
              placeholder="Décrivez précisément la panne ou la difficulté rencontrée..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
            {fieldErrors.description && (
              <div className="invalid-feedback">{fieldErrors.description.join(' ')}</div>
            )}
          </div>

          <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--border-light)' }}>
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Annuler
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              <Send size={16} /> {loading ? 'Transmission...' : 'Envoyer la demande'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
