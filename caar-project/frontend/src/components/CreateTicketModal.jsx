import React, { useState, useEffect } from 'react';
import { ticketsAPI, inventoryAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { X, Send, AlertCircle, Laptop, ArrowRight, ArrowLeft, Sparkles } from 'lucide-react';

// Two-step form: step 1 collects the description, step 2 (only shown when
// the AI has questions -- see apps/tickets/llm.py) asks up to 3 short
// clarifying questions before the ticket is actually created. If the AI
// isn't configured or has nothing to ask, step 2 is skipped entirely and
// submission behaves exactly as it did before this feature existed.
export default function CreateTicketModal({ isOpen, onClose, onTicketCreated }) {
  const { user } = useAuth();
  const [step, setStep] = useState('form'); // 'form' | 'questions'
  const [description, setDescription] = useState('');
  const [equipement, setEquipement] = useState('');
  const [equipementsList, setEquipementsList] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState([]);
  const [checkingQuestions, setCheckingQuestions] = useState(false);
  const [loading, setLoading] = useState(false);

  // Field errors for HTTP 400 responses
  const [fieldErrors, setFieldErrors] = useState({});
  const [nonFieldError, setNonFieldError] = useState(null);

  useEffect(() => {
    if (isOpen) {
      loadEquipements();
      resetForm();
    }
  }, [isOpen]);

  const resetForm = () => {
    setStep('form');
    setQuestions([]);
    setAnswers([]);
    setFieldErrors({});
    setNonFieldError(null);
  };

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

  const createTicket = async (detailsSupplementaires) => {
    setLoading(true);
    try {
      await ticketsAPI.createTicket({
        description,
        equipement: equipement || null,
        details_supplementaires: detailsSupplementaires && detailsSupplementaires.length > 0 ? detailsSupplementaires : null,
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
        setStep('form');
      } else {
        setNonFieldError(err.response?.data?.detail || 'Une erreur est survenue lors de la soumission.');
        setStep('form');
      }
    } finally {
      setLoading(false);
    }
  };

  // Step 1 "Continuer": ask the AI if it has clarifying questions. If it
  // doesn't (not configured, or nothing worth asking), just submit -- the
  // employee never even notices this step exists.
  const handleContinue = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setNonFieldError(null);

    if (!description.trim()) {
      setFieldErrors({ description: ['La description du problème est obligatoire.'] });
      return;
    }

    setCheckingQuestions(true);
    try {
      const res = await ticketsAPI.clarify(description, equipement);
      const qs = res.data?.questions || [];
      if (qs.length === 0) {
        await createTicket([]);
      } else {
        setQuestions(qs);
        setAnswers(qs.map(() => ''));
        setStep('questions');
      }
    } catch (err) {
      // Clarifying questions are a nice-to-have -- never let a failure here
      // block the employee from submitting their ticket.
      await createTicket([]);
    } finally {
      setCheckingQuestions(false);
    }
  };

  const handleSubmitAnswers = async (e) => {
    e.preventDefault();
    const detailsSupplementaires = questions
      .map((q, i) => ({ question: q, answer: answers[i]?.trim() || '' }))
      .filter((qa) => qa.answer);
    await createTicket(detailsSupplementaires);
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-light)', paddingBottom: '0.85rem' }}>
          <h3 style={{ fontSize: '1.15rem', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {step === 'form' ? (
              <><Laptop style={{ color: 'var(--caar-orange)' }} size={20} /> Nouvelle Demande d'Intervention</>
            ) : (
              <><Sparkles style={{ color: 'var(--caar-orange)' }} size={20} /> Quelques précisions</>
            )}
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

        {step === 'form' && (
          <form onSubmit={handleContinue} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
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
              <button type="submit" className="btn btn-primary" disabled={checkingQuestions || loading}>
                {checkingQuestions || loading ? 'Transmission...' : 'Continuer'} <ArrowRight size={16} />
              </button>
            </div>
          </form>
        )}

        {step === 'questions' && (
          <form onSubmit={handleSubmitAnswers} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: 0 }}>
              Ces quelques détails aident le technicien à diagnostiquer le problème plus vite. Vous pouvez laisser une question sans réponse si elle ne s'applique pas.
            </p>

            {questions.map((q, i) => (
              <div className="form-group" key={i}>
                <label className="form-label">{q}</label>
                <textarea
                  className="form-textarea"
                  rows={2}
                  placeholder="Votre réponse (optionnel)..."
                  value={answers[i] || ''}
                  onChange={(e) => setAnswers((prev) => prev.map((a, idx) => (idx === i ? e.target.value : a)))}
                />
              </div>
            ))}

            <div className="modal-actions" style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--border-light)' }}>
              <button type="button" onClick={() => setStep('form')} className="btn btn-secondary">
                <ArrowLeft size={16} /> Retour
              </button>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                <Send size={16} /> {loading ? 'Transmission...' : 'Envoyer la demande'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
