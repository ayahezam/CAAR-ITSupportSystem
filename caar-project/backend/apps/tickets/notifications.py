"""
Email notification sent to the IT department whenever an employee files a new
intervention request. Optional and best-effort, on the same terms as llm.py:

    Nothing in here ever raises. If TICKET_NOTIFICATION_EMAILS is blank, the
    mail backend is misconfigured, or the relay is down or slow, the employee
    still gets their ticket created and their success screen. A notification
    problem is an operational annoyance; blocking a submission on it would
    turn a mail outage into a helpdesk outage.

Delivery is synchronous -- send_mail() runs on the request thread -- because
the project has no task queue. EMAIL_TIMEOUT (10s by default) bounds the
damage; if notification volume ever justifies it, moving this to Celery is the
next step, and nothing else here would have to change.
"""

import logging

from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone

logger = logging.getLogger(__name__)

# Keep the email readable. The full description is always available on the
# ticket itself; a 400-character excerpt is enough to triage from a phone, and
# avoids mailing a pasted log file or a long screenshot transcription to
# whoever happens to be on the notification list.
DESCRIPTION_EXCERPT_CHARS = 400

# Bilingual subject: "Nouvelle intervention" is what a French-speaking admin
# sees in their inbox, the ticket id is what makes it searchable, and the
# demandeur's name is what makes it recognisable at a glance.
SUBJECT_PREFIX = "[CAAR IT Desk]"


def notification_recipients():
    """
    Addresses that should be told about new interventions. Read from settings on
    every call so it stays overridable per environment and in tests.
    """
    return tuple(settings.TICKET_NOTIFICATION_EMAILS or ())


def _excerpt(text, limit=DESCRIPTION_EXCERPT_CHARS):
    text = (text or "").strip()
    if len(text) <= limit:
        return text
    return text[:limit].rstrip() + " [...]"


def _ticket_link(ticket):
    base = (getattr(settings, "FRONTEND_BASE_URL", "") or "").rstrip("/")
    if not base:
        return None
    # No per-ticket route exists in the SPA -- the detail opens in a modal on
    # the history page -- so link there rather than to a URL that 404s.
    return f"{base}/history"


def build_subject(ticket):
    demandeur = ticket.demandeur if ticket.demandeur_id else None
    who = f"{demandeur.prenom} {demandeur.nom}" if demandeur else "employé inconnu"
    return f"{SUBJECT_PREFIX} Nouvelle intervention #{ticket.pk} — {who}"


def build_body(ticket):
    demandeur = ticket.demandeur if ticket.demandeur_id else None
    lines = [
        "Une nouvelle demande d'intervention a été déposée.",
        "",
        f"Numéro      : #{ticket.pk}",
    ]

    if ticket.date_demande:
        lines.append(
            "Reçue le    : "
            + timezone.localtime(ticket.date_demande).strftime("%d/%m/%Y à %H:%M")
        )
    else:
        lines.append("Reçue le    : (inconnue)")

    lines.append(f"Statut      : {ticket.get_statut_ticket_display()}")

    if demandeur:
        lines += [
            f"Demandeur   : {demandeur.prenom} {demandeur.nom} (matricule {demandeur.matricule})",
            f"Email       : {demandeur.email_entreprise}",
        ]
        if demandeur.affectation_id:
            lines.append(f"Affectation : {demandeur.affectation.lib_affectation}")
    else:
        lines.append("Demandeur   : (non renseigné)")

    if ticket.equipement_id:
        # Equipement.__str__ is its designation; the type adds the useful bit
        # ("PC portable" vs "imprimante") for a one-line summary.
        equipement = ticket.equipement
        lines.append(
            f"Equipement  : {equipement.designation} "
            f"({equipement.type_equipement.nom_type}, n° {equipement.num_inventaire})"
        )

    lines += [
        "",
        "Description :",
        _excerpt(ticket.description),
    ]

    link = _ticket_link(ticket)
    if link:
        lines += ["", f"Consulter la demande : {link}"]

    lines += [
        "",
        "---",
        "Message automatique envoyé par CAAR IT Desk. Ne pas répondre à cet e-mail.",
    ]
    return "\n".join(lines)


def notify_new_intervention(ticket):
    """
    Tell the configured recipients that a new intervention exists. Returns True
    if a message was handed to the mail backend, False if notifications are off
    or the send failed. Never raises.
    """
    recipients = notification_recipients()
    if not recipients:
        return False

    try:
        send_mail(
            subject=build_subject(ticket),
            message=build_body(ticket),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=list(recipients),
            fail_silently=False,
        )
    except Exception:
        # An unreachable relay, a bad password, a rejected sender address --
        # all of it gets logged and dropped. The ticket exists either way.
        logger.warning(
            "Could not send the new-intervention notification for ticket #%s. "
            "The ticket was still created.",
            ticket.pk,
            exc_info=True,
        )
        return False

    logger.info(
        "Notified %s about new intervention #%s.", ", ".join(recipients), ticket.pk
    )
    return True
