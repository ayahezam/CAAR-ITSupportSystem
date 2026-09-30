from django.conf import settings
from django.core.exceptions import ValidationError

DEFAULT_ALLOWED_EMAIL_DOMAINS = ("caar.dz",)


def allowed_email_domains():
    """
    Lower-cased, whitespace-stripped domains an account email may belong to.
    Read from settings on every call so per-environment overrides (and
    overriding_settings in tests) take effect immediately.
    """
    domains = getattr(settings, "ALLOWED_EMAIL_DOMAINS", DEFAULT_ALLOWED_EMAIL_DOMAINS)
    return tuple(d.strip().lower() for d in domains if d.strip())


def email_domain(value):
    return value.rpartition("@")[2].strip().lower()


def validate_email_domain(value):
    """
    Refuse any email that doesn't sit on an allowed domain.

    Attached to Employe.email_entreprise, so admin forms, ModelForms and DRF
    serializers all enforce it, and called explicitly by EmployeManager and
    both login views -- the login paths never build an Employe instance, so
    they'd otherwise be the one way to slip a foreign address past the field
    validator. An empty value is left alone: "required" is a field concern,
    this only decides which addresses are acceptable.
    """
    allowed = allowed_email_domains()
    if not allowed or not value:
        return
    if email_domain(value) not in allowed:
        raise ValidationError(
            f"Seules les adresses email du domaine {', '.join(allowed)} sont acceptees.",
            code="email_domain_not_allowed",
        )
