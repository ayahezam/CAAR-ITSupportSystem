import os
from datetime import timedelta
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / ".env")

SECRET_KEY = os.environ.get("SECRET_KEY", "insecure-dev-key")
DEBUG = os.environ.get("DEBUG", "0") == "1"
# Stripped because this is hand-edited in .env: "caar.dz, 192.168.1.10" would
# otherwise yield " 192.168.1.10", match nothing, and fail as a confusing
# "Bad Request" on the host that looks perfectly correct in the file.
ALLOWED_HOSTS = [
    host.strip()
    for host in os.environ.get("ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")
    if host.strip()
]
# Only needed when the browser talks to Django on a different origin than the one
# it loaded the page from. In production nginx serves the API on the same host
# as the React app, so this can stay empty.
CSRF_TRUSTED_ORIGINS = [
    origin.strip()
    for origin in os.environ.get("CSRF_TRUSTED_ORIGINS", "").split(",")
    if origin.strip()
]

# nginx terminates TLS in front of Django and passes the real scheme in
# X-Forwarded-Proto. Without trusting that header Django believes every request
# arrived over plain http, which breaks https URL building and CSRF's Origin
# check on the admin login form.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",

    "rest_framework",
    "rest_framework_simplejwt",
    "corsheaders",
    "django_filters",
    "smart_selects",

    "apps.employees",
    "apps.inventory",
    "apps.tickets",
    "apps.common",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

AUTH_USER_MODEL = "employees.Employe"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("POSTGRES_DB", "caar_db"),
        "USER": os.environ.get("POSTGRES_USER", "postgres"),
        "PASSWORD": os.environ.get("POSTGRES_PASSWORD", "mysecretpassword"),
        "HOST": os.environ.get("POSTGRES_HOST", "localhost"),
        "PORT": os.environ.get("POSTGRES_PORT", "5432"),
    }
}

# Only addresses on these domains may hold an account or sign in -- enforced
# by apps/common/validators.validate_email_domain, wired onto
# Employe.email_entreprise (Django Admin, forms, serializers) and called by
# both login views. Set to an empty value to lift the restriction entirely.
ALLOWED_EMAIL_DOMAINS = os.environ.get("ALLOWED_EMAIL_DOMAINS", "caar.dz").split(",")

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "fr-fr"
TIME_ZONE = "Africa/Algiers"
USE_I18N = True
USE_TZ = True

# Must be absolute (leading slash): with a relative value the {% static %} tag
# emits "static/admin/css/...", which the browser resolves against the current
# page -- so /admin/login/ would ask for /admin/static/admin/css/... and get a
# 404 instead of the admin stylesheet.
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.IsAuthenticated",
    ),
    "DEFAULT_FILTER_BACKENDS": ("django_filters.rest_framework.DjangoFilterBackend",),
    "DEFAULT_PAGINATION_CLASS": "apps.common.pagination.StandardPagination",
    "PAGE_SIZE": 20,
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(hours=8),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": True,
    "USER_ID_FIELD": "matricule",
    "USER_ID_CLAIM": "matricule",
}


CORS_ALLOWED_ORIGINS = os.environ.get("CORS_ALLOWED_ORIGINS", "http://localhost:5173").split(",")


# "Sign in with Google" -- verifies a Google ID token server-side and maps it
# onto an existing Employe by email; see apps/employees/views.py GoogleLoginView.
GOOGLE_OAUTH_CLIENT_ID = os.environ.get("GOOGLE_OAUTH_CLIENT_ID", "")
# Optional *extra* restriction on the Google account's hosted domain (the
# "hd" claim, e.g. a Workspace-managed caar.dz), on top of the
# ALLOWED_EMAIL_DOMAINS check GoogleLoginView already applies to the email
# itself. Left blank, any verified Google email on an allowed domain is
# accepted as long as it matches an existing employee record.
GOOGLE_WORKSPACE_DOMAIN = os.environ.get("GOOGLE_WORKSPACE_DOMAIN", "")


# AI-assisted ticket triage (clarifying questions + repair/replace narrative)
# via Groq's free-tier API -- see apps/tickets/llm.py. Left blank, both
# features silently no-op (ticket submission/viewing work exactly as before).
GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "")
GROQ_MODEL = os.environ.get("GROQ_MODEL", "openai/gpt-oss-20b")


# --- Email ------------------------------------------------------------------
# Outgoing mail for ticket notifications -- see apps/tickets/notifications.py.
# The backend is configurable so the same code works against whatever the
# company actually runs: a Google Workspace or Microsoft 365 relay, an internal
# MTA with no auth, or the console backend. dev.py forces the console backend so
# a developer never has mail settings filled in; production should override
# EMAIL_BACKEND (and the SMTP_* values below) through the environment.
#
# Nothing here is validated at startup: if the relay is unreachable the
# notification is logged and dropped, and ticket submission carries on.
EMAIL_BACKEND = os.environ.get("EMAIL_BACKEND", "django.core.mail.backends.console.EmailBackend")
EMAIL_HOST = os.environ.get("EMAIL_HOST", "localhost")
EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "25"))
EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "")
EMAIL_USE_TLS = os.environ.get("EMAIL_USE_TLS", "0") == "1"
EMAIL_USE_SSL = os.environ.get("EMAIL_USE_SSL", "0") == "1"
# Seconds before an SMTP send is abandoned. Without this a dead relay would hold
# the employee's ticket-submission request open until the OS TCP timeout.
EMAIL_TIMEOUT = int(os.environ.get("EMAIL_TIMEOUT", "10"))
# Must be an address the relay is allowed to send as -- for a Workspace or O365
# account, use that account's own @caar.dz address, not a personal one.
DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "caar-it-desk@caar.dz")

# Who gets told when a new intervention is filed. Comma-separated; blank
# disables notifications entirely and the feature no-ops silently.
TICKET_NOTIFICATION_EMAILS = [
    address.strip()
    for address in os.environ.get("TICKET_NOTIFICATION_EMAILS", "").split(",")
    if address.strip()
]
# Base URL of the React app, used to build the link inside notification emails.
# There is no per-ticket route -- the detail opens in a modal on /history -- so
# notifications point at that page.
FRONTEND_BASE_URL = os.environ.get("FRONTEND_BASE_URL", "http://localhost:5173")
