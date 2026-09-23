import React, { useState, useEffect, useMemo } from 'react';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import { historyAPI, ticketsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import TicketBadge from '../components/TicketBadge';
import {
  History, Building2, Briefcase, DoorOpen, Ticket, Search,
  RefreshCw, AlertCircle, ChevronDown, ChevronUp, Clock, CheckCircle2,
  UserCheck, Wrench, Lock, XCircle, Ban,
} from 'lucide-react';

// Visual config for each historique_* entry type. Kept separate from
// TicketBadge's STATUS_CONFIG since these describe employee record types,
// not ticket workflow states.
const TYPE_CONFIG = {
  affectation: { label: 'Affectation', icon: Building2, color: '#2563eb', bg: '#eff6ff' },
  poste: { label: 'Poste', icon: Briefcase, color: '#7c3aed', bg: '#f5f3ff' },
  bureau: { label: 'Bureau', icon: DoorOpen, color: '#0891b2', bg: '#ecfeff' },
};

// Ordered ticket lifecycle steps, each backed by a timestamp field already
// returned by InterventionSerializer -- no backend change needed for this tab.
const TICKET_STEPS = [
  { key: 'date_demande', label: 'Demande soumise', icon: Clock, alwaysDone: true },
  { key: 'date_validation_chef', label: 'Validation du chef', icon: CheckCircle2 },
  { key: 'date_assignation', label: 'Assignation technicien', icon: UserCheck },
  { key: 'date_resolution', label: 'Résolution technique', icon: Wrench },
  { key: 'date_cloture', label: 'Clôture', icon: Lock },
];

function formatDateTime(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    // date-only fields (e.g. date_affectation) come back as "YYYY-MM-DD"
    return value;
  }
  return d.toLocaleString('fr-FR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export default function HistoryPage() {
  const { isITStaff, isITManager } = useAuth();
  // Backend HistoriqueViewSet (affectation/poste/bureau movements) is
  // IsITStaff-only -- chefs and plain employees only ever get the ticket
  // lifecycle tab, which is naturally scoped to tickets they can already see.
  const canSeeEmployeeHistory = isITStaff || isITManager;
  const [activeTab, setActiveTab] = useState(canSeeEmployeeHistory ? 'affectations' : 'tickets');

  // --- Employee assignment history state ---
  const [entries, setEntries] = useState([]);
  const [entriesLoading, setEntriesLoading] = useState(true);
  const [entriesError, setEntriesError] = useState(null);
  const [typeFilter, setTypeFilter] = useState('all');
  const [employeeQuery, setEmployeeQuery] = useState('');

  // --- Ticket lifecycle history state ---
  const [tickets, setTickets] = useState([]);
  const [ticketsLoading, setTicketsLoading] = useState(true);
  const [ticketQuery, setTicketQuery] = useState('');
  const [ticketStatusFilter, setTicketStatusFilter] = useState('all');
  const [expandedTicketId, setExpandedTicketId] = useState(null);

  useEffect(() => {
    if (canSeeEmployeeHistory) {
      loadEntries();
    } else {
      setEntriesLoading(false);
    }
    loadTickets();
  }, []);

  const loadEntries = async () => {
    setEntriesLoading(true);
    setEntriesError(null);
    try {
      const res = await historyAPI.getEmployeeHistory();
      setEntries(res.data || []);
    } catch (err) {
      console.error('Failed to load employee history', err);
      setEntriesError("Erreur lors du chargement de l'historique des employés.");
    } finally {
      setEntriesLoading(false);
    }
  };

  const loadTickets = async () => {
    setTicketsLoading(true);
    try {
      const res = await ticketsAPI.getTickets();
      setTickets(res.data.results || res.data || []);
    } catch (err) {
      console.error('Failed to load ticket history', err);
    } finally {
      setTicketsLoading(false);
    }
  };

  const filteredEntries = useMemo(() => {
    const q = employeeQuery.trim().toLowerCase();
    return entries.filter((e) => {
      const matchesType = typeFilter === 'all' || e.type === typeFilter;
      const matchesQuery = !q || (e.employe_nom || '').toLowerCase().includes(q);
      return matchesType && matchesQuery;
    });
  }, [entries, typeFilter, employeeQuery]);

  const filteredTickets = useMemo(() => {
    const q = ticketQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      const matchesQuery =
        !q ||
        String(t.id).includes(q) ||
        t.description.toLowerCase().includes(q) ||
        (t.demandeur_nom && t.demandeur_nom.toLowerCase().includes(q)) ||
        (t.intervenant_nom && t.intervenant_nom.toLowerCase().includes(q));
      const matchesStatus = ticketStatusFilter === 'all' || t.statut_ticket === ticketStatusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [tickets, ticketQuery, ticketStatusFilter]);

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-content">
        <Navbar />

        <main className="page-container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
            <div>
              <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <History style={{ color: 'var(--caar-orange)' }} size={28} /> Historique &amp; Traçabilité
              </h1>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
                {canSeeEmployeeHistory
                  ? "Journal en lecture seule, réservé au personnel IT et à la direction DSI : mouvements d'affectation/poste/bureau des employés et cycle de vie complet des tickets d'intervention."
                  : 'Suivez ici le statut et le cycle de vie complet de vos demandes d\'intervention.'}
              </p>
            </div>
            <button
              onClick={() => { if (canSeeEmployeeHistory) loadEntries(); loadTickets(); }}
              className="btn btn-secondary btn-sm"
              title="Rafraîchir"
            >
              <RefreshCw size={16} /> Rafraîchir
            </button>
          </div>

          {/* Navigation Tabs -- only worth showing when there's more than one to pick from */}
          {canSeeEmployeeHistory && (
          <div style={{ display: 'flex', gap: '0.75rem', borderBottom: '1px solid var(--border-light)', marginBottom: '1.75rem', paddingBottom: '2px' }}>
            {[
              { id: 'affectations', label: 'Affectations, Postes & Bureaux', icon: Building2 },
              { id: 'tickets', label: "Cycle de vie des Tickets", icon: Ticket },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.65rem 1.25rem',
                    border: 'none',
                    background: 'none',
                    fontSize: '0.9rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                    color: isActive ? 'var(--caar-orange)' : 'var(--text-secondary)',
                    borderBottom: isActive ? '2px solid var(--caar-orange)' : '2px solid transparent',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <Icon size={18} /> {tab.label}
                </button>
              );
            })}
          </div>
          )}

          {/* TAB 1: EMPLOYEE ASSIGNMENT HISTORY */}
          {canSeeEmployeeHistory && activeTab === 'affectations' && (
            <>
              {entriesError && (
                <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fca5a5', color: '#dc2626', padding: '0.85rem 1rem', borderRadius: '8px', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <AlertCircle size={18} /> {entriesError}
                </div>
              )}

              <div className="caar-card" style={{ padding: '1rem', marginBottom: '1.5rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ position: 'relative', minWidth: '260px', flex: 1 }}>
                  <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    className="form-input"
                    style={{ paddingLeft: '2.5rem' }}
                    placeholder="Rechercher par nom d'employé..."
                    value={employeeQuery}
                    onChange={(e) => setEmployeeQuery(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', gap: '0.4rem', overflowX: 'auto', paddingBottom: '2px' }}>
                  {[
                    { id: 'all', label: 'Tous' },
                    { id: 'affectation', label: 'Affectations' },
                    { id: 'poste', label: 'Postes' },
                    { id: 'bureau', label: 'Bureaux' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setTypeFilter(tab.id)}
                      className="btn btn-sm"
                      style={{
                        backgroundColor: typeFilter === tab.id ? 'var(--caar-orange)' : '#ffffff',
                        color: typeFilter === tab.id ? '#ffffff' : 'var(--text-secondary)',
                        borderColor: typeFilter === tab.id ? 'var(--caar-orange)' : 'var(--border-light)',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {entriesLoading ? (
                <div style={{ textAlign: 'center', padding: '4rem 0', color: 'var(--text-muted)' }}>
                  Chargement de l'historique...
                </div>
              ) : filteredEntries.length === 0 ? (
                <div className="caar-card" style={{ textAlign: 'center', padding: '4rem 2rem', color: 'var(--text-muted)' }}>
                  <AlertCircle size={40} style={{ margin: '0 auto 1rem', display: 'block', opacity: 0.4 }} />
                  <h3 style={{ fontSize: '1.1rem', color: 'var(--text-main)', marginBottom: '0.35rem' }}>Aucun changement enregistré</h3>
                  <p style={{ fontSize: '0.9rem' }}>
                    Ce journal se remplit automatiquement dès qu'un employé change d'affectation, de poste ou de bureau.
                  </p>
                </div>
              ) : (
                <div className="caar-card" style={{ padding: '0.5rem 0' }}>
                  {filteredEntries.map((entry, idx) => {
                    const cfg = TYPE_CONFIG[entry.type] || TYPE_CONFIG.affectation;
                    const Icon = cfg.icon;
                    return (
                      <div
                        key={`${entry.type}-${entry.detail.id}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '1rem',
                          padding: '0.9rem 1.25rem',
                          borderBottom: idx === filteredEntries.length - 1 ? 'none' : '1px solid var(--border-light)',
                        }}
                      >
                        <div style={{
                          width: '36px', height: '36px', borderRadius: '10px',
                          backgroundColor: cfg.bg, color: cfg.color,
                          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                        }}>
                          <Icon size={18} />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: '600', color: 'var(--text-main)', fontSize: '0.9rem' }}>
                            {entry.employe_nom || `Employé (${entry.employe})`}
                          </div>
                          <div style={{ fontSize: '0.825rem', color: 'var(--text-secondary)' }}>
                            {entry.label}
                          </div>
                        </div>
                        <span
                          className="badge"
                          style={{ backgroundColor: cfg.bg, color: cfg.color, flexShrink: 0 }}
                        >
                          {cfg.label}
                        </span>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', flexShrink: 0, minWidth: '110px', textAlign: 'right' }}>
                          {formatDateTime(entry.date)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* TAB 2: TICKET LIFECYCLE HISTORY */}
          {activeTab === 'tickets' && (
            <>
              <div className="caar-card" style={{ padding: '1rem', marginBottom: '1.5rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ position: 'relative', minWidth: '260px', flex: 1 }}>
                  <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    className="form-input"
                    style={{ paddingLeft: '2.5rem' }}
                    placeholder="Rechercher par N° ticket, demandeur, technicien, description..."
                    value={ticketQuery}
                    onChange={(e) => setTicketQuery(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', gap: '0.4rem', overflowX: 'auto', paddingBottom: '2px' }}>
                  {[
                    { id: 'all', label: 'Tous' },
                    { id: 'nouveau', label: 'Nouveau' },
                    { id: 'approuve_chef', label: 'Approuvé Chef' },
                    { id: 'rejete_chef', label: 'Rejeté Chef' },
                    { id: 'assigne', label: 'Assigné IT' },
                    { id: 'en_cours', label: 'En cours' },
                    { id: 'a_verifier', label: 'À vérifier' },
                    { id: 'cloture', label: 'Clôturé' },
                    { id: 'annule', label: 'Annulé' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setTicketStatusFilter(tab.id)}
                      className="btn btn-sm"
                      style={{
                        backgroundColor: ticketStatusFilter === tab.id ? 'var(--caar-orange)' : '#ffffff',
                        color: ticketStatusFilter === tab.id ? '#ffffff' : 'var(--text-secondary)',
                        borderColor: ticketStatusFilter === tab.id ? 'var(--caar-orange)' : 'var(--border-light)',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {ticketsLoading ? (
                <div style={{ textAlign: 'center', padding: '4rem 0', color: 'var(--text-muted)' }}>
                  Chargement de l'historique des tickets...
                </div>
              ) : filteredTickets.length === 0 ? (
                <div className="caar-card" style={{ textAlign: 'center', padding: '4rem 2rem', color: 'var(--text-muted)' }}>
                  <AlertCircle size={40} style={{ margin: '0 auto 1rem', display: 'block', opacity: 0.4 }} />
                  <h3 style={{ fontSize: '1.1rem', color: 'var(--text-main)', marginBottom: '0.35rem' }}>Aucun ticket trouvé</h3>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {filteredTickets.map((ticket) => {
                    const isExpanded = expandedTicketId === ticket.id;
                    const isRejected = ticket.statut_ticket === 'rejete_chef';
                    const isCancelled = ticket.statut_ticket === 'annule';
                    return (
                      <div key={ticket.id} className="caar-card" style={{ padding: 0, overflow: 'hidden' }}>
                        <button
                          onClick={() => setExpandedTicketId(isExpanded ? null : ticket.id)}
                          style={{
                            width: '100%', display: 'flex', alignItems: 'center', gap: '1rem',
                            padding: '1rem 1.25rem', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left',
                          }}
                        >
                          <strong style={{ color: 'var(--caar-orange)', flexShrink: 0 }}>#{ticket.id}</strong>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: '600', color: 'var(--text-main)', fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {ticket.demandeur_nom || `Employé (${ticket.demandeur})`} — {ticket.description}
                            </div>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                              Ouvert le {formatDateTime(ticket.date_demande)}
                            </div>
                          </div>
                          <TicketBadge status={ticket.statut_ticket} displayLabel={ticket.statut_display} />
                          {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                        </button>

                        {isExpanded && (
                          <div style={{ padding: '0 1.25rem 1.25rem', borderTop: '1px solid var(--border-light)' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 0, marginTop: '1rem' }}>
                              {isRejected && (
                                <TimelineStep
                                  icon={XCircle}
                                  label="Rejeté par le chef"
                                  date={ticket.date_validation_chef}
                                  detail={ticket.commentaire_chef}
                                  done
                                  danger
                                />
                              )}
                              {!isRejected && TICKET_STEPS.map((step) => (
                                <TimelineStep
                                  key={step.key}
                                  icon={step.icon}
                                  label={step.label}
                                  date={ticket[step.key]}
                                  done={step.alwaysDone || Boolean(ticket[step.key])}
                                  detail={
                                    step.key === 'date_assignation' ? ticket.intervenant_nom
                                    : step.key === 'date_resolution' ? ticket.rapport_final
                                    : null
                                  }
                                />
                              ))}
                              {isCancelled && (
                                <TimelineStep
                                  icon={Ban}
                                  label="Annulée par le demandeur"
                                  date={ticket.date_annulation}
                                  detail={ticket.justification_annulation}
                                  done
                                  danger
                                />
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function TimelineStep({ icon: Icon, label, date, detail, done, danger = false }) {
  const color = danger ? '#dc2626' : done ? '#16a34a' : '#cbd5e1';
  return (
    <div style={{ display: 'flex', gap: '0.85rem', paddingBottom: '1rem', position: 'relative' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{
          width: '30px', height: '30px', borderRadius: '50%',
          backgroundColor: done ? (danger ? '#fef2f2' : '#f0fdf4') : '#f8fafc',
          color, border: `2px solid ${color}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          <Icon size={14} />
        </div>
        <div style={{ width: '2px', flex: 1, backgroundColor: 'var(--border-light)', marginTop: '2px' }} />
      </div>
      <div style={{ paddingBottom: '0.25rem' }}>
        <div style={{ fontWeight: '600', fontSize: '0.875rem', color: done ? 'var(--text-main)' : 'var(--text-muted)' }}>
          {label}
        </div>
        {date ? (
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{formatDateTime(date)}</div>
        ) : (
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>En attente</div>
        )}
        {detail && (
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '2px', fontStyle: 'italic' }}>
            {detail}
          </div>
        )}
      </div>
    </div>
  );
}
