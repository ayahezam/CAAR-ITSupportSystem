import React from 'react';
import TicketBadge from './TicketBadge';
import { useAuth } from '../context/AuthContext';
import { X, Laptop, User, Wrench, Calendar, RefreshCw, Lightbulb, Sparkles, Ban } from 'lucide-react';

function formatDateTime(value) {
  if (!value) return null;
  return new Date(value).toLocaleString('fr-FR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function formatDZD(value) {
  if (value === null || value === undefined) return null;
  return `${Math.round(value).toLocaleString('fr-FR')} DZD`;
}

// `recommandation` is the deterministic repair-vs-replace verdict (see
// Equipement.repair_or_replace_recommendation) -- hardware wear only, only
// present when equipment is linked. `analyseIa` is the LLM's write-up: when
// a verdict exists AND actually applies (a hardware issue), it explains
// that verdict; for anything else -- software/security issues, or no
// equipment linked at all, cases the deterministic algorithm has nothing
// to say about -- it's the AI's own independent opinion instead. Either
// can be present without the other, so this renders whichever is there.
function RecommendationCard({ recommandation, analyseIa }) {
  if (!recommandation && !analyseIa) return null;

  const isReplace = recommandation?.action === 'remplacer';
  const color = recommandation ? (isReplace ? '#b45309' : '#0f766e') : '#7c3aed';
  const bg = recommandation ? (isReplace ? '#fffbeb' : '#f0fdfa') : '#f5f3ff';
  const border = recommandation ? (isReplace ? '#fcd34d' : '#5eead4') : '#d8b4fe';
  const Icon = recommandation ? (isReplace ? RefreshCw : Wrench) : Sparkles;

  const hasCosts = recommandation?.cout_remplacement_estime !== null && recommandation?.cout_remplacement_estime !== undefined;

  return (
    <div style={{ marginBottom: '1.25rem' }}>
      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
        <Lightbulb size={13} /> {recommandation ? 'Recommandation (réparer ou remplacer)' : "Avis de l'IA (pas de calcul matériel applicable)"}
      </div>
      <div style={{
        backgroundColor: bg,
        border: `1px solid ${border}`,
        borderRadius: '10px',
        padding: '0.9rem 1rem',
      }}>
        {recommandation && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
              <Icon size={16} style={{ color }} />
              <span style={{ fontWeight: '700', color, fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                {isReplace ? 'Remplacer' : 'Réparer'}
              </span>
            </div>
            <div style={{ fontSize: '0.875rem', color: 'var(--text-main)', lineHeight: '1.55' }}>
              {recommandation.reason}
            </div>
            <div style={{
              display: 'flex', flexWrap: 'wrap', gap: '0.4rem 1.25rem', marginTop: '0.65rem',
              fontSize: '0.775rem', color: 'var(--text-muted)',
            }}>
              <span>Âge : <strong style={{ color: 'var(--text-secondary)' }}>{recommandation.age_annees} / {recommandation.duree_vie_ans} ans</strong></span>
              {hasCosts && (
                <>
                  <span>Valeur actuelle estimée : <strong style={{ color: 'var(--text-secondary)' }}>{formatDZD(recommandation.valeur_actuelle_estimee)}</strong></span>
                  <span>Réparation ≈ <strong style={{ color: 'var(--text-secondary)' }}>{formatDZD(recommandation.cout_reparation_estime)}</strong></span>
                  <span>Remplacement ≈ <strong style={{ color: 'var(--text-secondary)' }}>{formatDZD(recommandation.cout_remplacement_estime)}</strong></span>
                </>
              )}
            </div>
          </>
        )}

        {analyseIa && (
          <div style={recommandation ? { marginTop: '0.75rem', paddingTop: '0.65rem', borderTop: `1px solid ${border}` } : undefined}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.7rem', fontWeight: '700', color, textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '0.3rem' }}>
              <Sparkles size={12} /> Analyse IA
            </div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-main)', lineHeight: '1.55' }}>
              {analyseIa}
            </div>
          </div>
        )}
      </div>
    </div>
  );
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
  const { user, isITManager } = useAuth();
  if (!isOpen || !ticket) return null;

  // The repair-vs-replace call (and the qualitative details that feed it)
  // is IT-manager business, or the specific technician it's assigned to --
  // not the chef's, not other technicians', not the employee's. Keeps the
  // popup focused for everyone else instead of dumping cost analysis on
  // people who have no decision to make from it.
  const canSeeAiRecommendation = isITManager || (ticket.intervenant && user?.matricule === ticket.intervenant);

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

        <div className="ticket-detail-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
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

        {canSeeAiRecommendation && ticket.details_supplementaires && ticket.details_supplementaires.length > 0 && (
          <div style={{ marginBottom: '1.25rem' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '0.4rem' }}>
              Détails complémentaires (recueillis à la soumission)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {ticket.details_supplementaires.map((qa, i) => (
                <div key={i} style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '10px', padding: '0.7rem 0.9rem' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-secondary)' }}>{qa.question}</div>
                  <div style={{ fontSize: '0.875rem', color: 'var(--text-main)', marginTop: '2px' }}>{qa.answer}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {canSeeAiRecommendation && (
          <RecommendationCard recommandation={ticket.recommandation} analyseIa={ticket.analyse_ia} />
        )}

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

        {ticket.justification_annulation && (
          <div style={{ marginBottom: '1.25rem' }}>
            <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Ban size={13} /> Justification de l'annulation
            </div>
            <div style={{
              fontSize: '0.9rem', color: '#334155', lineHeight: '1.6', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
              backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '0.9rem 1rem',
            }}>
              {ticket.justification_annulation}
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
