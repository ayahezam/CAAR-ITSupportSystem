import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { ticketsAPI } from '../services/api';
import { useAuth } from './AuthContext';

const NotificationContext = createContext();

/**
 * Derive per-role notifications from the ticket list.
 *
 * Rules (match the backend workflow):
 *  - Demandeur:  ticket approved by chef → "Votre demande #N a été approuvée"
 *  - Demandeur:  ticket rejected by chef → "Votre demande #N a été rejetée"
 *  - Demandeur:  ticket assigned         → "Votre demande #N a été assignée à un technicien"
 *  - Demandeur:  ticket resolved (à_verifier) → "Votre demande #N est en attente de vérification"
 *  - Demandeur:  ticket closed           → "Votre demande #N a été clôturée"
 *  - Chef:       new ticket awaiting validation → "La demande #N de [prenom nom] attend votre validation"
 *  - IT staff:   ticket assigned to them → "La demande #N vous a été assignée"
 *  - IT manager: ticket approved by chef → "La demande #N est prête pour assignation"
 */
function deriveNotifications(tickets, user, isChef, isITStaff, isITManager) {
  if (!tickets || !user) return [];
  const notifs = [];

  for (const t of tickets) {
    const id = t.id;
    const shortDesc = t.description?.slice(0, 40) + (t.description?.length > 40 ? '…' : '');
    const demandeurName = t.demandeur
      ? `${t.demandeur.prenom ?? ''} ${t.demandeur.nom ?? ''}`.trim()
      : 'un employé';

    const isOwnTicket = t.demandeur?.matricule === user.matricule;
    const isAssignedToMe = t.intervenant?.matricule === user.matricule;

    // --- Demandeur-facing ---
    if (isOwnTicket) {
      if (t.statut_ticket === 'approuve_chef') {
        notifs.push({
          id: `ticket-${id}-approuve`,
          ticketId: id,
          type: 'success',
          title: `Demande #${id} approuvée`,
          message: `Votre demande a été approuvée par le chef et est en attente d'assignation.`,
          timestamp: t.date_validation_chef ?? t.date_demande,
        });
      }
      if (t.statut_ticket === 'rejete_chef') {
        notifs.push({
          id: `ticket-${id}-rejete`,
          ticketId: id,
          type: 'danger',
          title: `Demande #${id} rejetée`,
          message: t.commentaire_chef
            ? `Rejetée par le chef : « ${t.commentaire_chef.slice(0, 80)} »`
            : 'Votre demande a été rejetée par le chef de service.',
          timestamp: t.date_validation_chef ?? t.date_demande,
        });
      }
      if (t.statut_ticket === 'assigne') {
        const techName = t.intervenant
          ? `${t.intervenant.prenom ?? ''} ${t.intervenant.nom ?? ''}`.trim()
          : 'un technicien';
        notifs.push({
          id: `ticket-${id}-assigne`,
          ticketId: id,
          type: 'info',
          title: `Demande #${id} assignée`,
          message: `Votre demande a été assignée à ${techName}.`,
          timestamp: t.date_assignation ?? t.date_demande,
        });
      }
      if (t.statut_ticket === 'a_verifier') {
        notifs.push({
          id: `ticket-${id}-a_verifier`,
          ticketId: id,
          type: 'warning',
          title: `Demande #${id} résolue`,
          message: `Votre demande a été résolue et attend votre confirmation de clôture.`,
          timestamp: t.date_resolution ?? t.date_demande,
        });
      }
      if (t.statut_ticket === 'cloture') {
        notifs.push({
          id: `ticket-${id}-cloture`,
          ticketId: id,
          type: 'muted',
          title: `Demande #${id} clôturée`,
          message: `Votre demande a été clôturée avec succès.`,
          timestamp: t.date_cloture ?? t.date_demande,
        });
      }
      if (t.statut_ticket === 'annule') {
        notifs.push({
          id: `ticket-${id}-annule`,
          ticketId: id,
          type: 'muted',
          title: `Demande #${id} annulée`,
          message: `Votre demande a été annulée.`,
          timestamp: t.date_annulation ?? t.date_demande,
        });
      }
    }

    // --- Chef-facing: new tickets pending their validation ---
    if (isChef && !isITManager && t.statut_ticket === 'nouveau' && !isOwnTicket) {
      notifs.push({
        id: `ticket-${id}-chef-pending`,
        ticketId: id,
        type: 'warning',
        title: `Validation requise — #${id}`,
        message: `La demande de ${demandeurName} attend votre validation.`,
        timestamp: t.date_demande,
      });
    }

    // --- IT staff: ticket assigned to them ---
    if (isITStaff && isAssignedToMe && t.statut_ticket === 'assigne') {
      notifs.push({
        id: `ticket-${id}-assigned-to-me`,
        ticketId: id,
        type: 'info',
        title: `Demande #${id} assignée à vous`,
        message: `La demande « ${shortDesc} » vous a été confiée.`,
        timestamp: t.date_assignation ?? t.date_demande,
      });
    }

    // --- IT manager: tickets ready to assign ---
    if (isITManager && t.statut_ticket === 'approuve_chef') {
      notifs.push({
        id: `ticket-${id}-ready-assign`,
        ticketId: id,
        type: 'info',
        title: `Demande #${id} prête pour assignation`,
        message: `La demande de ${demandeurName} a été approuvée et attend un technicien.`,
        timestamp: t.date_validation_chef ?? t.date_demande,
      });
    }
  }

  // Sort newest first
  notifs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  return notifs;
}

const STORAGE_KEY_PREFIX = 'caar_notif_read_';

export function NotificationProvider({ children }) {
  const { user, isChef, isITStaff, isITManager } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [readIds, setReadIds] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_PREFIX + (user?.matricule ?? 'anon'));
      return new Set(raw ? JSON.parse(raw) : []);
    } catch {
      return new Set();
    }
  });
  const [open, setOpen] = useState(false);
  const intervalRef = useRef(null);

  const storageKey = STORAGE_KEY_PREFIX + (user?.matricule ?? 'anon');

  // Persist readIds whenever they change
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify([...readIds]));
    } catch { /* ignore */ }
  }, [readIds, storageKey]);

  const fetchAndDerive = useCallback(async () => {
    if (!user) return;
    try {
      const res = await ticketsAPI.getTickets();
      const tickets = res.data?.results ?? res.data ?? [];
      const derived = deriveNotifications(tickets, user, isChef, isITStaff, isITManager);
      setNotifications(derived);
    } catch {
      // Silently fail — don't spam the user with errors for a background poll
    }
  }, [user, isChef, isITStaff, isITManager]);

  // Initial fetch + polling every 30 seconds
  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return;
    }
    fetchAndDerive();
    intervalRef.current = setInterval(fetchAndDerive, 30_000);
    return () => clearInterval(intervalRef.current);
  }, [user, fetchAndDerive]);

  const unreadCount = notifications.filter((n) => !readIds.has(n.id)).length;

  const markAllRead = useCallback(() => {
    setReadIds((prev) => {
      const next = new Set(prev);
      notifications.forEach((n) => next.add(n.id));
      return next;
    });
  }, [notifications]);

  const markRead = useCallback((id) => {
    setReadIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const toggleOpen = useCallback(() => {
    setOpen((prev) => {
      if (!prev) {
        // Mark all as read when opening
        setReadIds((r) => {
          const next = new Set(r);
          notifications.forEach((n) => next.add(n.id));
          return next;
        });
      }
      return !prev;
    });
  }, [notifications]);

  const closePanel = useCallback(() => setOpen(false), []);

  return (
    <NotificationContext.Provider
      value={{ notifications, unreadCount, open, toggleOpen, closePanel, markRead, markAllRead, readIds }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used within a NotificationProvider');
  return ctx;
}
