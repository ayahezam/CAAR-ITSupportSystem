from django.core.exceptions import ImproperlyConfigured

from .base import *  # noqa

DEBUG = False

SECURE_SSL_REDIRECT = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True

STORAGES = {
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage",
    },
}
MIDDLEWARE.insert(1, "whitenoise.middleware.WhiteNoiseMiddleware")  # noqa: F405

# Ticket notifications have to reach a real mailbox in production, so the console
# backend inherited from base.py is refused outright. EMAIL_BACKEND and the
# SMTP_* values still come from the environment -- this only guarantees nobody
# deploys to the company server believing mail is being sent when it is really
# only printed to stdout.
if EMAIL_BACKEND == "django.core.mail.backends.console.EmailBackend":  # noqa: F405
    raise ImproperlyConfigured(
        "EMAIL_BACKEND is still the console backend: ticket notifications would go to "
        "stdout instead of the IT manager's mailbox. Set EMAIL_BACKEND to "
        "django.core.mail.backends.smtp.EmailBackend (plus EMAIL_HOST, EMAIL_PORT, "
        "EMAIL_HOST_USER, EMAIL_HOST_PASSWORD and EMAIL_USE_TLS) in the environment."
    )
