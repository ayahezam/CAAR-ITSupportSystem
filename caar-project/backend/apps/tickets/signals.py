"""
Signal receivers for the tickets app. Wired up from TicketsConfig.ready()
(see apps.py), so importing the app is all it takes.
"""

import logging

from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import Intervention
from .notifications import notify_new_intervention

logger = logging.getLogger(__name__)


@receiver(post_save, sender=Intervention, dispatch_uid="tickets.notify_new_intervention")
def send_new_intervention_notification(sender, instance, created, **kwargs):
    """
    Tell the IT department when a ticket is filed.

    Fires on post_save rather than from the view's perform_create() so that
    creation is covered wherever it happens: the public API, a manager action,
    a data import, a management command, the shell. Keeping it in one place
    means a second creation path cannot quietly skip the notification.

    created=True is what keeps this single-fire. Updates to an existing ticket
    -- and there are many, since the whole approval workflow mutates rows --
    must not re-notify. This is also safe against the "re-saving a NOUVEAU
    ticket" case: even an explicit reset back to nouveau re-enters post_save
    with created=False, so no duplicate mail is possible.
    """
    if not created:
        return

    try:
        notify_new_intervention(instance)
    except Exception:
        # notify_new_intervention already swallows its own failures. This guard
        # is for anything unforeseen in the body-building code above it, and
        # exists because a post_save receiver that raises would roll back the
        # insert -- taking the employee's ticket down with it.
        logger.warning(
            "Unexpected failure building the new-intervention notification for "
            "ticket #%s. The ticket was still created.",
            instance.pk,
            exc_info=True,
        )
