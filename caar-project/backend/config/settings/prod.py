import os
import warnings

from django.core.exceptions import ImproperlyConfigured

from .base import *  # noqa

DEBUG = False

# base.py falls back to a placeholder that is published in this repository. On
# the company server that would mean anyone can forge session cookies and signed
# values, so unlike the mail settings below there is no "do it later" state worth
# allowing -- an unset key has to stop the boot rather than quietly weaken it.
_INSECURE_KEY = "insecure-dev-key"
if not SECRET_KEY or SECRET_KEY == _INSECURE_KEY:  # noqa: F405
    raise ImproperlyConfigured(
        "SECRET_KEY is unset or still the placeholder. Generate one with "
        "`openssl rand -base64 50` and put it in .env. Changing it later signs "
        "everyone out (sessions and refresh tokens stop validating)."
    )

# HTTPS is deliberately not switched on unconditionally. nginx terminates TLS in
# front of Django, and until a certificate actually sits in front of this server,
# forcing a redirect or pinning HSTS would lock everyone out of the admin over
# plain http. Once the domain resolves here and certbot has run, set
# SECURE_SSL_REDIRECT=1 and SECURE_HSTS_SECONDS=31536000 in .env.
#
# The secure-cookie flags follow SECURE_SSL_REDIRECT, because a Secure cookie is
# never sent back over plain http -- pinning them on unconditionally would log
# everyone out on every request while the site is still http-only.
SECURE_SSL_REDIRECT = os.environ.get("SECURE_SSL_REDIRECT", "0") == "1"
SESSION_COOKIE_SECURE = SECURE_SSL_REDIRECT
CSRF_COOKIE_SECURE = SECURE_SSL_REDIRECT
SECURE_HSTS_SECONDS = int(os.environ.get("SECURE_HSTS_SECONDS", "0"))
SECURE_HSTS_INCLUDE_SUBDOMAINS = SECURE_HSTS_SECONDS > 0

# WhiteNoise serves /static/ from inside the container, so nginx proxies static
# assets straight through and no shared volume is needed.
STORAGES = {
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage",
    },
}
MIDDLEWARE.insert(1, "whitenoise.middleware.WhiteNoiseMiddleware")  # noqa: F405

# Ticket notifications have to reach a real mailbox. The console backend
# inherited from base.py is refused outright when EMAIL_STRICT=1, so nobody can
# deploy to the company server believing mail is being sent when it is really
# only printed to the container logs. It is a warning rather than a hard failure
# by default, because a first deployment may go up before the relay credentials
# exist; turn EMAIL_STRICT on once they do.
_CONSOLE_BACKEND = "django.core.mail.backends.console.EmailBackend"
if EMAIL_BACKEND == _CONSOLE_BACKEND:  # noqa: F405
    _message = (
        "EMAIL_BACKEND is the console backend: ticket notifications will be "
        "printed to the logs instead of reaching the IT manager's mailbox. Set "
        "EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend plus "
        "EMAIL_HOST, EMAIL_PORT, EMAIL_HOST_USER, EMAIL_HOST_PASSWORD and "
        "EMAIL_USE_TLS in .env, and set EMAIL_STRICT=1 to make this fatal."
    )
    if os.environ.get("EMAIL_STRICT", "0") == "1":
        raise ImproperlyConfigured(_message)
    warnings.warn(_message, RuntimeWarning, stacklevel=2)
