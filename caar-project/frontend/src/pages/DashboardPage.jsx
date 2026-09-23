import React, { useState, useEffect } from 'react';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { ticketsAPI } from '../services/api';
import TicketBadge from '../components/TicketBadge';
import CreateTicketModal from '../components/CreateTicketModal';
import TicketActionModal from '../components/TicketActionModal';
import TicketDetailModal from '../components/TicketDetailModal';
import {
  Plus, Search, RefreshCw, CheckCircle2,
  Wrench, UserCheck, Play, Lock, AlertCircle, Laptop, Trash2, Ban
} from 'lucide-react';

export default function DashboardPage() {
  const { user, isChef, isITStaff, isITManager } = useAuth();
  // A plain employee: not a chef, not IT staff/manager. The backend already
  // scopes GET /tickets/ to their own submissions only (apps/tickets/views.py
  // InterventionViewSet.get_queryset) -- this just tailors the UI to match,
  // since "Demandeur"/"Actions" columns are meaningless when every row is
  // themselves and they have no workflow actions to take.
  const isPlainEmployee = !isChef && !isITStaff && !isITManager;

  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [actionModalConfig, setActionModalConfig] = useState({ isOpen: false, type: null, ticket: null });
  const [detailTicket, setDetailTicket] = useState(null);

  useEffect(() => {
    loadTickets();
  }, []);

  const loadTickets = async () => {
    setLoading(true);
    try {
      const res = await ticketsAPI.getTickets();
      setTickets(res.data.results || res.data || []);
    } catch (err) {
      console.error('Failed to load tickets', err);
    } finally {
      setLoading(false);
    }
  };

  // Workflow actions
  const handleValidateChef = async (ticketId) => {
    try {
      await ticketsAPI.validateChef(ticketId);
      loadTickets();
    } catch (err) {
      alert(err.response?.data?.detail || 'Erreur lors de l\'approbation.');
    }
  };

  const handleStartTechnician = async (ticketId) => {
    try {
      await ticketsAPI.startTicket(ticketId);
      loadTickets();
    } catch (err) {
      alert(err.response?.data?.detail || 'Erreur lors du démarrage.');
    }
  };

  const handleCloseManager = async (ticketId) => {
    try {
      await ticketsAPI.closeTicket(ticketId);
      loadTickets();
    } catch (err) {
      alert(err.response?.data?.detail || 'Erreur lors de la clôture.');
    }
  };

  const openActionModal = (type, ticket) => {
    setActionModalConfig({ isOpen: true, type, ticket });
  };

  const handleDeleteTicket = async (ticketId) => {
    if (!confirm('Supprimer définitivement cette demande ? Cette action est irréversible.')) return;
    try {
      await ticketsAPI.deleteTicket(ticketId);
      loadTickets();
    } catch (err) {
      alert(err.response?.data?.detail || 'Erreur lors de la suppression.');
    }
  };

  // Filter & Search logic
  const filteredTickets = tickets.filter((t) => {
    const matchesStatus = statusFilter === 'all' || t.statut_ticket === statusFilter;
    const q = searchQuery.toLowerCase();
    const matchesSearch = 
      !q ||
      t.description.toLowerCase().includes(q) ||
      (t.demandeur_nom && t.demandeur_nom.toLowerCase().includes(q)) ||
      (t.equipement && t.equipement.toLowerCase().includes(q)) ||
      String(t.id).includes(q);
    return matchesStatus && matchesSearch;
  });

  // Calculate statistics
  const stats = {
    total: tickets.length,
    nouveau: tickets.filter((t) => t.statut_ticket === 'nouveau').length,
    enCours: tickets.filter((t) => ['assigne', 'en_cours'].includes(t.statut_ticket)).length,
    cloture: tickets.filter((t) => t.statut_ticket === 'cloture').length,
  };

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-content">
        <Navbar />

        <main className="page-container">
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
            <div>
              <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-main)' }}>
                {isPlainEmployee ? 'Mes Demandes d\'Intervention' : 'Tableau de Bord des Interventions IT'}
              </h1>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
                {isPlainEmployee
                  ? 'Signalez un problème technique et suivez le statut de vos demandes.'
                  : 'Suivi et gestion centralisée des demandes d\'assistance technique.'}
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button onClick={loadTickets} className="btn btn-secondary btn-sm" title="Rafraîchir">
                <RefreshCw size={16} /> Rafraîchir
              </button>
              <button onClick={() => setIsCreateModalOpen(true)} className="btn btn-primary">
                <Plus size={18} /> Nouvelle Demande
              </button>
            </div>
          </div>

          {/* Metrics summary cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.25rem', marginBottom: '2rem' }}>
            <div className="caar-card" style={{ padding: '1.25rem' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                {isPlainEmployee ? 'Mes Demandes' : 'Total Tickets'}
              </div>
              <div style={{ fontSize: '1.8rem', fontWeight: '700', color: 'var(--text-main)', marginTop: '0.25rem' }}>{stats.total}</div>
            </div>
            <div className="caar-card" style={{ padding: '1.25rem', borderLeft: '4px solid #64748b' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: '600', color: '#64748b', textTransform: 'uppercase' }}>
                {isPlainEmployee ? 'En attente' : 'En attente Chef'}
              </div>
              <div style={{ fontSize: '1.8rem', fontWeight: '700', color: '#64748b', marginTop: '0.25rem' }}>{stats.nouveau}</div>
            </div>
            <div className="caar-card" style={{ padding: '1.25rem', borderLeft: '4px solid var(--caar-orange)' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--caar-orange)', textTransform: 'uppercase' }}>
                {isPlainEmployee ? 'En cours' : 'En cours IT'}
              </div>
              <div style={{ fontSize: '1.8rem', fontWeight: '700', color: 'var(--caar-orange)', marginTop: '0.25rem' }}>{stats.enCours}</div>
            </div>
            <div className="caar-card" style={{ padding: '1.25rem', borderLeft: '4px solid #16a34a' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: '600', color: '#16a34a', textTransform: 'uppercase' }}>Résolus / Clôturés</div>
              <div style={{ fontSize: '1.8rem', fontWeight: '700', color: '#16a34a', marginTop: '0.25rem' }}>{stats.cloture}</div>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="caar-card" style={{ padding: '1rem', marginBottom: '1.5rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ position: 'relative', minWidth: '260px', flex: 1 }}>
              <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="form-input"
                style={{ paddingLeft: '2.5rem' }}
                placeholder={isPlainEmployee ? 'Rechercher dans mes demandes...' : 'Rechercher par N° ticket, demandeur, équipement...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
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
                  onClick={() => setStatusFilter(tab.id)}
                  className="btn btn-sm"
                  style={{
                    backgroundColor: statusFilter === tab.id ? 'var(--caar-orange)' : '#ffffff',
                    color: statusFilter === tab.id ? '#ffffff' : 'var(--text-secondary)',
                    borderColor: statusFilter === tab.id ? 'var(--caar-orange)' : 'var(--border-light)',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Tickets Data Table */}
          {loading ? (
            <div style={{ textAlign: 'center', padding: '4rem 0', color: 'var(--text-muted)' }}>
              Chargement des tickets d'intervention...
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="caar-card" style={{ textAlign: 'center', padding: '4rem 2rem', color: 'var(--text-muted)' }}>
              <AlertCircle size={40} style={{ margin: '0 auto 1rem', display: 'block', opacity: 0.4 }} />
              <h3 style={{ fontSize: '1.1rem', color: 'var(--text-main)', marginBottom: '0.35rem' }}>Aucun ticket trouvé</h3>
              <p style={{ fontSize: '0.9rem' }}>Aucune demande d'intervention ne correspond à vos filtres.</p>
            </div>
          ) : (
            <div className="caar-table-container">
              <table className="caar-table">
                <thead>
                  <tr>
                    <th>N° Ticket</th>
                    {!isPlainEmployee && <th>Demandeur</th>}
                    <th>Description du problème</th>
                    <th>Équipement</th>
                    <th>Statut</th>
                    <th>Technicien IT</th>
                    <th>Date demande</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTickets.map((ticket) => {
                    const isAssignedTech = user?.matricule === ticket.intervenant;
                    const isOwnTicket = user?.matricule === ticket.demandeur;
                    const isCancellableStage = ['approuve_chef', 'assigne', 'en_cours', 'a_verifier'].includes(ticket.statut_ticket);

                    return (
                      <tr
                        key={ticket.id}
                        onClick={() => setDetailTicket(ticket)}
                        style={{ cursor: 'pointer' }}
                        title="Cliquer pour voir le détail complet"
                      >
                        <td><strong style={{ color: 'var(--caar-orange)' }}>#{ticket.id}</strong></td>
                        {!isPlainEmployee && (
                          <td>
                            <strong>{ticket.demandeur_nom || `Employé (${ticket.demandeur})`}</strong>
                          </td>
                        )}
                        <td style={{ maxWidth: '300px' }}>
                          <div style={{ fontWeight: '500', color: 'var(--text-main)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                            {ticket.description}
                          </div>
                          {ticket.commentaire_chef && (
                            <div style={{ fontSize: '0.75rem', color: '#dc2626', marginTop: '2px' }}>
                              Note chef: {ticket.commentaire_chef}
                            </div>
                          )}
                          {ticket.rapport_final && (
                            <div style={{ fontSize: '0.75rem', color: '#16a34a', marginTop: '2px' }}>
                              Rapport: {ticket.rapport_final}
                            </div>
                          )}
                        </td>
                        <td>
                          {ticket.equipement ? (
                            <span style={{ fontSize: '0.85rem', fontWeight: '600', color: '#2563eb', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Laptop size={14} /> {ticket.equipement}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Aucun</span>
                          )}
                        </td>
                        <td>
                          <TicketBadge status={ticket.statut_ticket} displayLabel={ticket.statut_display} />
                        </td>
                        <td>
                          {ticket.intervenant_nom ? (
                            <span style={{ fontSize: '0.85rem', fontWeight: '600', color: '#7c3aed' }}>
                              {ticket.intervenant_nom}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Non assigné</span>
                          )}
                        </td>
                        <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          {new Date(ticket.date_demande).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </td>
                        {/* State-Gated Action Buttons */}
                        <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                          <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                            {/* Demandeur, own ticket: delete outright while still NOUVEAU (nobody
                                has acted on it yet, nothing to justify); once a chef has approved
                                it, cancelling requires a justification instead of a hard delete. */}
                            {isOwnTicket && ticket.statut_ticket === 'nouveau' && (
                              <button
                                onClick={() => handleDeleteTicket(ticket.id)}
                                className="btn btn-danger btn-sm"
                                title="Supprimer la demande"
                              >
                                <Trash2 size={14} /> Supprimer
                              </button>
                            )}
                            {isOwnTicket && isCancellableStage && (
                              <button
                                onClick={() => openActionModal('cancel', ticket)}
                                className="btn btn-secondary btn-sm"
                                style={{ borderColor: '#64748b', color: '#64748b' }}
                                title="Annuler la demande (justification requise)"
                              >
                                <Ban size={14} /> Annuler
                              </button>
                            )}

                            {/* 1. NOUVEAU: only the chef of the demandeur's affectation can Approve or Reject
                                (backend: IsChefOfDemandeur -- not IT staff, not the IT manager) */}
                            {ticket.statut_ticket === 'nouveau' && isChef && (
                              <>
                                <button
                                  onClick={() => handleValidateChef(ticket.id)}
                                  className="btn btn-success btn-sm"
                                  title="Approuver la demande"
                                >
                                  <CheckCircle2 size={14} /> Approuver
                                </button>
                                <button
                                  onClick={() => openActionModal('reject', ticket)}
                                  className="btn btn-danger btn-sm"
                                  title="Rejeter la demande"
                                >
                                  Rejeter
                                </button>
                              </>
                            )}

                            {/* 2. APPROUVE_CHEF: IT Manager can Assign Technician */}
                            {ticket.statut_ticket === 'approuve_chef' && isITManager && (
                              <button
                                onClick={() => openActionModal('assign', ticket)}
                                className="btn btn-primary btn-sm"
                              >
                                <UserCheck size={14} /> Assigner Technicien
                              </button>
                            )}

                            {/* 3. ASSIGNE: only the assigned technician can Start Work
                                (backend: start() checks ticket.intervenant_id == request.user.pk) */}
                            {ticket.statut_ticket === 'assigne' && isAssignedTech && (
                              <button
                                onClick={() => handleStartTechnician(ticket.id)}
                                className="btn btn-primary btn-sm"
                              >
                                <Play size={14} /> Démarrer
                              </button>
                            )}

                            {/* 4. EN_COURS: only the assigned technician can Resolve
                                (backend: resolve() checks ticket.intervenant_id == request.user.pk) */}
                            {ticket.statut_ticket === 'en_cours' && isAssignedTech && (
                              <button
                                onClick={() => openActionModal('resolve', ticket)}
                                className="btn btn-success btn-sm"
                              >
                                <Wrench size={14} /> Résoudre
                              </button>
                            )}

                            {/* 5. A_VERIFIER: IT Manager can Close ticket */}
                            {ticket.statut_ticket === 'a_verifier' && isITManager && (
                              <button
                                onClick={() => handleCloseManager(ticket.id)}
                                className="btn btn-secondary btn-sm"
                                style={{ borderColor: '#16a34a', color: '#16a34a' }}
                              >
                                <Lock size={14} /> Clôturer
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </main>

        {/* Modals */}
        <CreateTicketModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          onTicketCreated={loadTickets}
        />

        <TicketActionModal
          isOpen={actionModalConfig.isOpen}
          type={actionModalConfig.type}
          ticket={actionModalConfig.ticket}
          onClose={() => setActionModalConfig({ isOpen: false, type: null, ticket: null })}
          onSuccess={loadTickets}
        />

        <TicketDetailModal
          isOpen={Boolean(detailTicket)}
          ticket={detailTicket}
          onClose={() => setDetailTicket(null)}
        />
      </div>
    </div>
  );
}
