from django.apps import AppConfig


class TicketsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.tickets"

    def ready(self):
        # Registers the new-intervention notification receiver.
        from . import signals  # noqa: F401
