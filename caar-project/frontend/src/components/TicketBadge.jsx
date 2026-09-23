import React from 'react';
import { Clock, CheckCircle2, XCircle, UserCheck, Wrench, FileSearch, Lock, Ban } from 'lucide-react';

const STATUS_CONFIG = {
  nouveau: { label: 'Nouveau', className: 'badge-nouveau', icon: Clock },
  approuve_chef: { label: 'Approuvé (Chef)', className: 'badge-approuve_chef', icon: CheckCircle2 },
  rejete_chef: { label: 'Rejeté (Chef)', className: 'badge-rejete_chef', icon: XCircle },
  assigne: { label: 'Assigné IT', className: 'badge-assigne', icon: UserCheck },
  en_cours: { label: 'En cours', className: 'badge-en_cours', icon: Wrench },
  a_verifier: { label: 'À vérifier', className: 'badge-a_verifier', icon: FileSearch },
  cloture: { label: 'Clôturé', className: 'badge-cloture', icon: Lock },
  annule: { label: 'Annulé', className: 'badge-annule', icon: Ban },
};

export default function TicketBadge({ status, displayLabel }) {
  const config = STATUS_CONFIG[status] || {
    label: displayLabel || status,
    className: 'badge-cloture',
    icon: Clock,
  };

  const Icon = config.icon;

  return (
    <span className={`badge ${config.className}`}>
      <Icon size={13} />
      {displayLabel || config.label}
    </span>
  );
}
