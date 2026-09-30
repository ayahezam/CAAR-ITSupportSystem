# CAAR Intervention System — Technical Documentation

This document explains **how the code works**: what each file does, how the pieces call into each other, and why specific Django/DRF mechanisms were used. It assumes familiarity with Python and basic Django concepts (models, views, migrations) but explains every project-specific choice.

---

## 1. Repository layout

```
caar-project/
├── backend/
│   ├── config/                  # Django project package: settings, root URLs, entry points
│   ├── apps/
│   │   ├── employees/           # Employe (custom auth user), Poste, Affectation, Bureau, historiques
│   │   ├── inventory/           # TypeEquipement, Equipement
│   │   ├── tickets/             # Intervention (the ticket workflow) + notification emails
│   │   └── common/              # Shared permission classes, pagination
│   ├── manage.py
│   ├── requirements/{base,dev,prod}.txt
│   ├── Dockerfile
│   └── entrypoint.sh
├── frontend/                    # empty placeholder, not built yet
├── docker-compose.yml / .override.yml / .prod.yml
├── .env.example
└── README.md
```

Every Django app follows the same five-file pattern: `models.py` (data + business rules), `admin.py` (Django Admin UI), `serializers.py` (API input/output shape), `views.py` (API endpoints + permission wiring), `urls.py` (routing). Reading them in that order, per app, is the fastest way to understand a feature end to end.

---

## 2. The Docker/environment layer

### `backend/Dockerfile`
Builds the Python image the `backend` container runs. Key mechanism: the `ARG REQUIREMENTS_FILE=requirements/dev.txt` line lets `docker-compose.yml` (dev) and `docker-compose.prod.yml` (prod) build the *same* Dockerfile with different dependency sets, without duplicating the file. `docker-compose.yml` never overrides this arg, so it silently defaults to `dev.txt`; `docker-compose.prod.yml` explicitly passes `requirements/prod.txt`.

### `backend/entrypoint.sh`
Runs every time the `backend` container starts (it's the container's `command`). Two responsibilities:
1. `python manage.py migrate --noinput` — applies any pending migrations automatically, so a teammate pulling new migration files just needs `docker compose up`, not a separate manual step.
2. Branches on `$DEBUG`: `"1"` runs Django's dev server (`runserver`, auto-reloading, single-threaded, verbose errors); anything else runs `gunicorn` (production WSGI server, multi-worker, no auto-reload). This is why `dev.txt` doesn't need `gunicorn` installed and `prod.txt` doesn't need `django-extensions`.

### `docker-compose.yml`
Defines two services:
- **`db`**: `postgres:18-alpine`. The volume mount `pgdata:/var/lib/postgresql` (not `/var/lib/postgresql/data` — that changed in the Postgres 18 image) persists data across container restarts. `healthcheck` runs `pg_isready` so `backend`'s `depends_on: condition: service_healthy` genuinely waits for Postgres to accept connections, not just for the container process to exist.
- **`backend`**: builds from `./backend`, mounts `./backend:/app` as a **bind mount** — meaning edits to Python files on your host are immediately visible inside the running container, no rebuild needed (only `requirements/*.txt` changes require a rebuild, since those are baked into the image at build time).

`docker-compose.override.yml` is loaded automatically alongside the base file in dev (Compose's default behavior) and adds host port mappings (`8000:8000`, `5433:5432`) that the base file intentionally omits — so a production compose invocation (`docker-compose.yml` + `docker-compose.prod.yml`, explicitly, no override) never accidentally exposes the database.

### `.env` / `.env.example`
Read by two different mechanisms: `env_file: .env` in `docker-compose.yml` injects every line as an environment variable inside the `backend` container (this is how `DEBUG`, `POSTGRES_*`, `SECRET_KEY` reach Django); Compose *also* reads `.env` from the project root directly to resolve `${POSTGRES_DB}`-style variables inside `docker-compose.yml` itself (used in the `db` service's `environment:` block). Same file, two independent consumers.

---

## 3. Django project configuration — `backend/config/`

### `settings/base.py`
The shared settings all environments inherit. Notable non-default choices, in the order they appear:

- **`INSTALLED_APPS`**: beyond Django's defaults, includes `rest_framework`, `rest_framework_simplejwt`, `corsheaders`, `django_filters`, `smart_selects` (third-party), then the four project apps.
- **`AUTH_USER_MODEL = "employees.Employe"`**: tells Django to use our custom user model instead of the built-in one. This single line is why `Employe` needs `AbstractBaseUser`/`PermissionsMixin` (see §4) and why it must be set before the first migration ever runs — Django bakes the user model reference into other apps' migrations (like `admin` and `auth`) the first time they're created.
- **`DATABASES`**: pulls connection info from `os.environ[...]` (not `.get()` — a deliberate choice: if a required env var is missing, Django should fail loudly at startup rather than silently connecting to nothing).
- **`REST_FRAMEWORK`**: configures DRF globally.
  - `DEFAULT_AUTHENTICATION_CLASSES` has **two** entries: `JWTAuthentication` (what a real frontend/mobile client uses — reads an `Authorization: Bearer <token>` header) and `SessionAuthentication` (what makes the browsable API's "Log in" link work, using Django's normal cookie-based session). Both are checked on every request; whichever succeeds first wins.
  - `DEFAULT_PERMISSION_CLASSES: IsAuthenticated` — the global default; individual viewsets override this with stricter classes from `apps/common/permissions.py` where needed.
  - `DEFAULT_PAGINATION_CLASS` points at `apps.common.pagination.StandardPagination`.
- **`SIMPLE_JWT`**: `USER_ID_FIELD` / `USER_ID_CLAIM` are both set to `"matricule"`. This overrides simplejwt's hardcoded default of `"id"` — since `Employe`'s primary key is `matricule`, not an auto-incrementing `id`, without this override token generation crashes with `AttributeError: 'Employe' object has no attribute 'id'`.
- **`CORS_ALLOWED_ORIGINS`**: whitelists which frontend origin(s) may call the API from a browser; read from an env var so it can differ between dev (`localhost:5173`, a typical Vite dev server port) and production.
- **Email settings** (`EMAIL_*`, `DEFAULT_FROM_EMAIL`, `TICKET_NOTIFICATION_EMAILS`, `FRONTEND_BASE_URL`): drive the new-intervention notifications, all env-driven so no credential is committed — see §6 for the reasoning behind the console-backend default and the production guard.

### `settings/dev.py` / `settings/prod.py`
Both do `from .base import *` then layer environment-specific overrides. `dev.py` adds `django_extensions` (extra `manage.py` commands like `shell_plus`) and forces `DEBUG = True`. `prod.py` forces `DEBUG = False` and adds the standard Django security hardening (`SECURE_SSL_REDIRECT`, HSTS, secure cookies) plus `whitenoise` for serving static files without needing a separate nginx static-file mount. `prod.py` also refuses to start if `EMAIL_BACKEND` is still the console backend (§6) — a startup failure is the right outcome there, since the alternative is a deploy that appears healthy while silently printing every notification to stdout.

### `urls.py`
The root URL table. Each `path(...)/include(...)` line maps a URL prefix to an app's own `urls.py` (see §4–6 below for what's inside each). Two entries aren't tied to a project app:
- `api-auth/` → DRF's built-in login/logout views, purely for the browsable API's session login (§7).
- `chaining/` → `django-smart-selects`' AJAX endpoint, called by client-side JS whenever the `bureau` dropdown needs to re-fetch options after `affectation` changes (§4, `Employe.bureau`).

### `wsgi.py` / `asgi.py`
Standard Django entry points. `wsgi.py` is what `gunicorn` actually imports and runs in production (`config.wsgi:application`); `asgi.py` exists for completeness/future async support but isn't currently used by anything in this project (no websockets, no async views).

---

## 4. `apps/employees/` — identity, org structure, audit trail

This is the largest app because `AUTH_USER_MODEL` lives here alongside the organizational data it depends on.

### `models.py`

**`Poste`** — a job title. Trivial lookup table: `code_poste` (auto-increment PK), `lib_poste` (display name).

**`Affectation`** — a department/agency. `type_affectation` is constrained to three values via `TextChoices` (`agence directe` / `departement` / `agence indirecte`), which Django renders as a dropdown in forms and validates against on save. `chef` is a nullable `ForeignKey` to `Employe` (`related_name="affectations_dirigees"`) identifying who heads that agency — every ticket submitted by an employee in this affectation must be approved by this person before it reaches the IT manager (see §6). `Affectation.clean()` enforces that a chef must themselves belong to the affectation they head (`self.chef.affectation_id != self.pk` raises), so you can't accidentally make someone from Agency B the chef of Agency A.

**`Bureau`** — a physical room, belonging to exactly one `Affectation` via a plain `ForeignKey` (many bureaus per affectation is fine — that relationship isn't restricted).

**`EmployeManager`** — a custom `BaseUserManager` subclass. Required because `Employe` isn't Django's built-in user model; `create_user()`/`create_superuser()` are what `manage.py createsuperuser` and any programmatic user creation actually call. Note the signature takes `matricule, email_entreprise, nom, prenom` positionally — this matches `REQUIRED_FIELDS` on `Employe` and is why `createsuperuser` prompts for exactly those fields.

**`Employe`** — the custom user model. Inherits `AbstractBaseUser` (gives password hashing, `last_login`, `is_authenticated`) and `PermissionsMixin` (gives `is_superuser`, `groups`, `user_permissions`, and the `has_perm()`/`has_module_perms()` methods Django Admin relies on). Field-by-field:
- `matricule` is the primary key (`primary_key=True`), not an auto-increment `id` — this is the single fact that ripples out into the `SIMPLE_JWT` config above and into every `db_column="matricule"` foreign key pointing at this table.
- `USERNAME_FIELD = "email_entreprise"` — tells Django's auth system this is the field used to log in (checked by `AuthenticationBackend`, referenced by the login forms in both `/admin/` and `/api-auth/login/`).
- `poste` / `affectation`: plain `ForeignKey`s, nullable, `SET_NULL` on delete (deleting a `Poste` shouldn't delete the employees who held it — it should just orphan the reference).
- `bureau`: this is a **`ChainedForeignKey`** from `django-smart-selects`, not a plain Django field. It behaves like a `ForeignKey` with `unique=True` (enforcing "at most one employee per bureau" at the database level — Postgres rejects a second row with the same `bureau_id`) **plus** it carries metadata (`chained_field="affectation"`, `chained_model_field="affectation"`) that Django Admin's form-rendering code reads to attach a JavaScript widget: when you change the `affectation` dropdown on an edit page, JS calls the `chaining/` URL (registered in root `urls.py`) which returns only the bureaus belonging to that affectation, and the `bureau` `<select>` repopulates live, no page reload. This is a UI/admin-form feature only — it does not run for API requests, which is why the `clean()`/serializer checks below still exist independently.
- `clean()`: the actual enforcement layer, independent of the UI feature above. Compares `self.bureau.affectation_id` against `self.affectation_id` and raises `ValidationError` on mismatch. Django Admin calls this automatically (every `ModelForm` calls `instance.full_clean()` during validation); **raw ORM calls like `Employe.objects.create(...)` or `.save()` do not call `clean()` automatically** — only `full_clean()` does. This matters if you ever write a script or shell command that bypasses forms.

**`HistoriqueAffectation` / `HistoriquePoste` / `HistoriqueBureau`** — three near-identical audit tables. Each stores `(employe, <the old value>, <the date it changed>)`. Nothing in the API or admin writes to these directly — they're populated exclusively by the signal below.

### `signals.py`
A `pre_save` receiver on `Employe`. Runs on *every* save, but early-returns if `instance.pk` is falsy (brand-new employee, nothing to compare against) or if the employee can't be found in the DB yet (`Employe.DoesNotExist` — same "new record" case, belt-and-suspenders). For an existing employee, it fetches the **current** (pre-save) database row, compares each of `affectation_id`/`poste_id`/`bureau_id` against the incoming (about-to-be-saved) values, and for each field that changed, inserts one row into the matching `Historique*` table recording the *old* value plus today's date. This is registered via `EmployeesConfig.ready()` in `apps.py` — Django signal receivers must be imported somewhere for the `@receiver` decorator to actually connect them, and `AppConfig.ready()` is the documented place to do that import.

### `admin.py`
`EmployeAdmin` subclasses Django's built-in `UserAdmin` rather than plain `ModelAdmin`, which is what gives it the password-change-widget, the "Personal info"/"Permissions" fieldset grouping pattern, and correct handling of hashed passwords in forms. `fieldsets` (shown when editing) and `add_fieldsets` (shown when creating) are deliberately different: creation only asks for identity fields (`matricule`, `email_entreprise`, `nom`, `prenom`, password) — `poste`/`affectation`/`bureau` are assigned afterward, on a second edit. This is also why the `ChainedForeignKey` widget only visibly matters on the *edit* page, not the add page — `bureau` isn't part of the add form at all.

The other five model admins (`Affectation`, `Bureau`, `Poste`, and the three `Historique*`) are plain `ModelAdmin` registrations. The `Historique*` admins set `readonly_fields` to *every* field on the model (`[f.name for f in Model._meta.fields]`) — since these rows are only ever created by the signal, the admin exists purely so someone can *view* history, never to hand-edit or fabricate an audit entry through the UI.

### `serializers.py`
- `PosteSerializer` / `AffectationSerializer` / `BureauSerializer`: plain `ModelSerializer`s, no custom logic — straightforward field-for-field JSON representations.
- `EmployeSerializer`: adds three read-only "display name" fields (`poste_lib`, `affectation_lib`, `bureau_nom`) via `source="poste.lib_poste"` etc. — this is a common DRF pattern to avoid the frontend needing a second request just to show a human-readable label instead of a raw foreign-key ID. `matricule` and `is_staff` are `read_only_fields` — a normal employee should never be able to set their own `is_staff` flag through the API, even accidentally. Its `validate()` mirrors the model's `clean()` check for `bureau`/`affectation` consistency (see model notes above for why both layers exist).
- `EmployeMeSerializer`: currently identical to `EmployeSerializer`, kept as a separate class specifically so `/api/employees/me/` can diverge later (e.g., exposing a field only the employee themselves should see) without touching the admin-facing serializer.

### `views.py`
- `PosteViewSet` / `AffectationViewSet` / `BureauViewSet`: full `ModelViewSet` (all CRUD operations), gated by `IsITManager` — only a superuser can create/edit/delete organizational structure.
- `EmployeViewSet`: deliberately a `ReadOnlyModelViewSet`, not a full one — employee records are managed through `/admin/`, not self-service through the API. `get_queryset()` uses `select_related` to avoid N+1 queries when the serializer's `poste_lib`/`affectation_lib`/`bureau_nom` fields access those related objects. The `@action(detail=False, methods=["get"])` decorator on `me()` is DRF's mechanism for adding a custom endpoint to a viewset beyond the standard list/retrieve/create/update/delete — it becomes `GET /api/employees/me/`, and its `permission_classes=[permissions.IsAuthenticated]` **overrides** the viewset's class-level `IsITManager` just for this one action, since any logged-in employee (not just managers) should be able to see their own profile.

### `urls.py`
A DRF `DefaultRouter` auto-generates the full REST URL set (list/create at `/`, retrieve/update/delete at `/<pk>/`) for each registered viewset. Registration order matters here: `router.register("", EmployeViewSet, ...)` uses an empty prefix, so it must be registered *last* — otherwise it would swallow requests meant for `postes/`, `affectations/`, `bureaux/` before those more specific patterns get a chance to match.

---

## 5. `apps/inventory/` — equipment templates and instances

### `models.py`
**`TypeEquipement`** is a *template*: `champs_requis` (a `JSONField` storing a plain array of strings, e.g. `["ram", "cpu", "disque"]`) declares which spec fields matter for that category of equipment.

**`Equipement`** is an *instance* of a type. `caracteristiques` (also `JSONField`, but storing an object/dict, not an array) is meant to hold exactly the keys the linked `TypeEquipement.champs_requis` demands, with real values. `quantite` uses Django's `PositiveIntegerField`, which generates a database-level `CHECK (quantite >= 0)` constraint on its own — the explicit `CheckConstraint` in `Meta.constraints` (named `quantite_non_negative`) is redundant with that but was added anyway to make the business rule visible directly in the model's `Meta`.

`clean()` does the spec-matching check: builds a `set` from `champs_requis`, a `set` from `caracteristiques.keys()`, and raises if `required - provided` (set difference) is non-empty. Same caveat as `Employe.clean()`: only fires through `full_clean()` (forms, or explicit calls), not on a bare `.save()`.

**`bureau` is required, not optional, and every piece of equipment must belong to a specific room — there is no more "assigned to the whole department, no specific bureau" option.** This is a deliberate business rule: ownership traceability needs to be at the room level, not the department level. `bureau` is a `ChainedForeignKey` (from `django-smart-selects`), not a plain `ForeignKey` — this is what powers the live-filtered dropdown in Django Admin (see below), exactly the same mechanism used for `Employe.bureau` in §4. `chained_field="affectation"` tells the widget to watch a sibling form field named `affectation` — critically, **that field does not exist on this model at all**; it only exists as a form-only field added in `EquipementAdminForm` (below). The `ChainedForeignKey` class itself is what makes `smart_selects`' security check pass (it explicitly refuses to serve the AJAX filtering endpoint for any model that doesn't declare at least one real `ChainedForeignKey`/`ChainedManyToManyField` field — see `smart_selects/views.py`'s `filterchain()`), even though the actual filtering here is driven by a field that isn't part of the persisted schema.

There is **no stored `affectation` column on `Equipement` at all.** Instead:
```python
@property
def affectation_id(self):
    """The department this equipment belongs to, derived from its bureau."""
    return self.bureau.affectation_id
```
This is a plain Python property, not a database field. Two consequences worth knowing:
- You can call `some_equipement.affectation_id` on a loaded instance (used in `Intervention.clean()`, §6).
- You **cannot** filter a queryset with it — `Equipement.objects.filter(affectation_id=5)` raises a `FieldError`, since there's no such column for the ORM to query. Anywhere equipment needs to be filtered by department, the code uses `bureau__affectation_id` instead (a real join), e.g. in `InterventionCreateSerializer.__init__` (§6).

`location_label` is a `@property` too, now just `str(self.bureau)` — simpler than before, since there's no longer an affectation fallback to consider.

### `admin.py`
`TypeEquipementAdmin` is a plain `ModelAdmin`. `EquipementAdmin` uses a custom `EquipementAdminForm` specifically to solve a real usability problem: multiple agencies can have bureaus with the same name (e.g. every agency has a "Bureau 1"), which made the plain `bureau` dropdown confusing to pick from correctly. `EquipementAdminForm` adds:
```python
affectation = forms.ModelChoiceField(queryset=Affectation.objects.all(), required=False, ...)
```
— a form field that exists **purely as a UI filter**, is never part of `Meta.fields` being saved, and is explicitly stripped out in `clean()` (`cleaned_data.pop("affectation", None)`) before the form ever tries to save it to the model (which has no such field). Its only job is to sit next to `bureau` in the DOM with the right field name so `bureau`'s `ChainedForeignKey`-generated JavaScript widget can watch it and re-fetch bureau options live as it changes. On the edit page, `__init__` pre-populates this filter field's initial value from `self.instance.bureau.affectation_id`, so editing existing equipment shows the correct agency already selected rather than starting blank.

### `serializers.py`
`EquipementSerializer.validate()` re-implements the same required-keys check as the model's `clean()` — deliberately duplicated (not called via `full_clean()`) so API-originated `POST`/`PATCH` requests get a proper DRF `400` instead of an uncaught Django `ValidationError` producing a `500`. `affectation_lib` is exposed as a read-only display field via `source="bureau.affectation.lib_affectation"` — note the double-hop through the relation, since there's no direct `affectation` field to source from anymore.

### `views.py`
`EquipementViewSet` filters on `bureau` and `bureau__affectation` (not a direct `affectation` field, for the same reason as above) via `filterset_fields`, and `select_related("type_equipement", "bureau", "bureau__affectation")` to avoid N+1 queries when the serializer resolves `affectation_lib` and `location_label`.

---

## 6. `apps/tickets/` — the core workflow

### `models.py`
`Intervention.Statut` now has **seven** states, not five — a chef-approval step was inserted between submission and IT assignment:

```
nouveau → approuve_chef → assigne → en_cours → a_verifier → cloture
   ↓
rejete_chef  (terminal — the chef declined it)
```

- `NOUVEAU` — submitted, waiting on the demandeur's chef (`Affectation.chef`, §4).
- `APPROUVE_CHEF` — the chef signed off; now waiting on the IT manager to assign a technician.
- `REJETE_CHEF` — terminal. The chef declined it; nothing downstream ever sees it.
- The remaining four (`ASSIGNE`, `EN_COURS`, `A_VERIFIER`, `CLOTURE`) are unchanged from before.

Two new fields track the chef step: `date_validation_chef` (stamped on either approval or rejection — it's a "when did the chef decide" timestamp, not specifically an approval timestamp) and `commentaire_chef` (free text, populated on rejection to record why).

**Six** transition methods now, not four — same convention as before (these are the *only* methods that should ever change `statut_ticket`; nothing else in the codebase sets it directly):
- `valider_par_chef()` — requires `NOUVEAU`, moves to `APPROUVE_CHEF`.
- `rejeter_par_chef(commentaire="")` — requires `NOUVEAU`, moves to `REJETE_CHEF`, terminal.
- `assigner(intervenant)` — **now requires `APPROUVE_CHEF`, not `NOUVEAU`** — this is the actual enforcement of "the chef must approve before IT can assign." A ticket can no longer skip straight from submission to assignment.
- `demarrer()`, `resoudre()`, `cloturer()` — unchanged.

`clean()` is new on this model — it enforces that a ticket's equipment must belong to the *same* agency as the demandeur submitting it:
```python
def clean(self):
    if self.equipement_id and self.demandeur_id:
        equipement_affectation_id = self.equipement.affectation_id  # the derived property, §5
        demandeur_affectation_id = self.demandeur.affectation_id
        if equipement_affectation_id and demandeur_affectation_id and equipement_affectation_id != demandeur_affectation_id:
            raise ValidationError({"equipement": "..."})
```
Both sides of the comparison must be non-`None` for the check to actually run — if either the equipment's bureau has no affectation, or the demandeur has no affectation set, the check is silently skipped rather than blocking. Like every other `clean()` in this codebase, this fires automatically through Django Admin's forms, but **not** on a bare `.save()` — the serializer-level check below is the one that actually guarantees this for API requests.

### `serializers.py`
`InterventionCreateSerializer` (what an employee submitting a ticket actually sees) enforces the same-agency rule in two independent layers:
- **`__init__`** narrows the `equipement` field's queryset to only equipment in the requester's own agency, via `Equipement.objects.filter(bureau__affectation_id=user.affectation_id)` — note this uses the real `bureau__affectation_id` join, not the `.affectation_id` property (which, per §5, can't be used in a queryset filter at all). If the requester has no `affectation_id`, the queryset is `.none()` — they'd see no equipment options rather than everything.
- **`validate_equipement()`** is the hard backend check, independent of whatever the client actually sent — even a raw API call bypassing the narrowed dropdown gets rejected here if `value.affectation_id != user.affectation_id`.

`ChefRejectSerializer` is new — a plain (non-`ModelSerializer`) serializer validating the optional `commentaire` on a rejection request, same pattern as `AssignSerializer`/`ResolveSerializer`.

`InterventionSerializer`'s field list grew to include `date_validation_chef` and `commentaire_chef`, both read-only (set only by the transition methods, never directly).

### `views.py`
Two new `@action` endpoints, both `POST`, both gated by the new `IsChefOfDemandeur` permission class (§8):
- `/api/tickets/<id>/validate_chef/` → calls `ticket.valider_par_chef()`.
- `/api/tickets/<id>/reject_chef/` → validates against `ChefRejectSerializer`, then calls `ticket.rejeter_par_chef(commentaire)`.

`get_queryset()` gained a third visibility tier. Previously it was a simple two-way branch (`is_staff` sees everything, everyone else sees only their own tickets). Now:
```python
led_affectation_ids = list(user.affectations_dirigees.values_list("pk", flat=True))
if led_affectation_ids:
    return qs.filter(Q(demandeur=user) | Q(demandeur__affectation_id__in=led_affectation_ids))
return qs.filter(demandeur=user)
```
`user.affectations_dirigees` is the reverse accessor Django auto-generates from `Affectation.chef`'s `related_name` — if the logged-in user chairs one or more affectations, they additionally see every ticket submitted by employees in those affectations (not just their own), which is what lets a chef actually find the tickets waiting on their approval. This is a queryset-level filter, same enforcement principle as the original staff/non-staff split — visibility is enforced at the database-query layer, not hidden in the UI.

### `notifications.py` + `signals.py` — emailing the IT department
An email is sent to the addresses in `TICKET_NOTIFICATION_EMAILS` every time an employee files a new intervention. Three design choices are worth knowing:

- **The hook is a `post_save` signal, not a call in `perform_create()`.** Putting it in the signal (registered from `TicketsConfig.ready()`) means creation is covered wherever it happens — the public API, a manager action, a data import, the management shell — so a second creation path can't quietly skip the notification. The receiver is gated on `created=True`, which is what makes it single-fire: the entire approval workflow mutates the row many times over, and each of those `save()` calls re-enters `post_save` with `created=False`. It's also safe against a ticket explicitly reset back to `nouveau`, which re-enters `post_save` with `created=False` too.
- **Nothing in the path can raise.** `notify_new_intervention()` wraps `send_mail()` in a bare `except` that logs a warning and returns `False`; the receiver wraps *that* in a second guard. This is not defensive padding — a `post_save` receiver that raises rolls back the enclosing transaction, so an unreachable SMTP relay would take the employee's ticket down with it. Same "optional integration" contract as `apps/tickets/llm.py`: a blank recipient list makes the feature no-op silently.
- **Delivery is synchronous**, because the project has no task queue. `EMAIL_TIMEOUT` (10s) bounds how long a dead relay can hold the request thread; if notification volume justifies it, moving this to Celery is the natural next step and nothing else here would change. Note `bulk_create()` bypasses signals entirely, so bulk imports don't notify.

The email is plain text: ticket number, receipt time, status, the demandeur's name/matricule/email/affectation, the equipment if one was named, the description truncated to 400 characters, and a link to `/history` (the SPA has no per-ticket route — detail opens in a modal, per §9 — so linking to a ticket-specific URL would 404).

Configuration is entirely env-driven in `settings/base.py` (`EMAIL_BACKEND`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS`, `EMAIL_TIMEOUT`, `DEFAULT_FROM_EMAIL`, `TICKET_NOTIFICATION_EMAILS`, `FRONTEND_BASE_URL`). Two deliberate guards: the backend defaults to the **console** backend, so a developer sees mail in `docker compose logs` without configuring anything, and `settings/prod.py` raises `ImproperlyConfigured` at startup if `EMAIL_BACKEND` is *still* the console one — otherwise a production deploy would quietly print notifications to stdout while the IT manager waits for mail that never arrives. For a Workspace or O365 account, `EMAIL_HOST_USER`/`EMAIL_HOST_PASSWORD` should be a `caar.dz` account with an app password, and `DEFAULT_FROM_EMAIL` must be an address that relay is allowed to send as.

---

## 7. Authentication end-to-end

Two independent auth mechanisms are configured, serving different clients:

**JWT (`rest_framework_simplejwt`)** — for the real frontend and any programmatic client. Flow: `POST /api/auth/login/` with `email_entreprise`/`password` → `CaarTokenObtainPairView` (from root `urls.py`) authenticates against `Employe.USERNAME_FIELD` → returns `{access, refresh}`. Every subsequent request carries `Authorization: Bearer <access>`; `JWTAuthentication` (in `DEFAULT_AUTHENTICATION_CLASSES`) decodes it, reads the `matricule` claim (per the `USER_ID_CLAIM` override), and looks up `Employe.objects.get(matricule=...)` to populate `request.user`. `access` expires after 8 hours; `POST /api/auth/refresh/` exchanges a valid `refresh` token for a new `access` without re-entering a password.

**Email domain restriction** — accounts only exist, and only sign in, on the domains listed in `ALLOWED_EMAIL_DOMAINS` (`caar.dz` by default). One validator, `validate_email_domain` in `apps/common/validators.py`, is the single source of truth, deliberately applied at each layer that can be reached independently (the same "duplicate on purpose" principle used elsewhere in this codebase):

- **On the model field** — `Employe.email_entreprise` carries it in `validators=[...]`, so Django Admin, `ModelForm`s and DRF `ModelSerializer`s all enforce it via `full_clean()` without any of them knowing the rule exists. Covered by migration `employees/0005_alter_employe_email_entreprise.py`. Note this is a *Python-level* validator: `Employe.objects.filter(...).save()` still bypasses it, the same caveat that applies to every other `clean()` in this project.
- **In `EmployeManager.create_user`** — `create_user()` never calls `full_clean()`, so the field validator doesn't fire for programmatic creation. This is what keeps `manage.py createsuperuser`, `create_accounts.py`, `create_agence_chef.py` and `seed_data.py` on the same domain as the admin forms. It raises `django.core.exceptions.ValidationError`, which `createsuperuser` converts into a clean CLI error rather than a traceback.
- **In both login views** — `CaarTokenObtainPairView` and `GoogleLoginView` call the validator directly, because neither builds an `Employe` instance, so the field validator is never in their path. The password check runs *before* the account lookup, so a foreign address is rejected identically whether or not it exists — the endpoint is not an oracle for which emails are registered. `GoogleLoginView` checks the email Google reports rather than only the `hd` claim, since `hd` is simply absent from personal Google accounts; `GOOGLE_WORKSPACE_DOMAIN` remains as an optional extra restriction on top.

The comparison is on the exact domain and is case-insensitive, so `Foo@CAAR.DZ` passes and near-misses (`sub.caar.dz`, `evil.caar.dz.co`) do not. Set `ALLOWED_EMAIL_DOMAINS` to an empty value to lift the restriction entirely.

**Session auth (`rest_framework.authentication.SessionAuthentication`)** — purely a development convenience, powering the "Log in" link inside DRF's browsable API pages (visiting any `/api/...` URL directly in a browser). Uses Django's ordinary cookie-based session, the same mechanism `/admin/` uses. `/api-auth/login/` and `/api-auth/logout/` (from `include("rest_framework.urls")`) are the login/logout views themselves.

Both authentication classes are checked on every request; DRF tries each in order and uses whichever succeeds. A real production frontend should only ever need the JWT flow — session auth exists so a developer can click around the API in a browser without crafting `curl` commands with Bearer headers by hand.

---

## 8. `apps/common/` — cross-cutting pieces

**`permissions.py`** — four custom DRF permission classes, all mapped onto existing Django auth flags or the `Affectation.chef` relation rather than a dedicated role field (a deliberate current simplification, noted as a likely future refinement):
- `IsITStaff` → `request.user.is_staff`
- `IsITManager` → `request.user.is_superuser` (a strict subset of IT staff — every manager is staff, not every staff member is a manager)
- `IsOwnerOrITStaff` → object-level check (`has_object_permission`, called after `get_object()` in a detail view) comparing `obj.demandeur_id` to the requester
- `IsChefOfDemandeur` → object-level check comparing `obj.demandeur.affectation.chef_id` to the requester — deliberately scoped to *that specific ticket's* chef, not "any chef" and not IT staff; gates the `/validate_chef/` and `/reject_chef/` ticket actions (§6)

**`pagination.py`** — `StandardPagination` (20 items/page, capped at 100 via `max_page_size` even if a client requests more) is set as the DRF-wide default, which is why every list endpoint's response is wrapped in `{"count", "next", "previous", "results"}` rather than a bare array.

**`validators.py`** — `validate_email_domain`, the single allowed-domain check described in §7. It reads `ALLOWED_EMAIL_DOMAINS` on every call rather than at import time, so it works as a Django field validator and is overridable per environment (or in tests) without being re-imported.

---

## 9. Request lifecycle — a worked example

Tracing `POST /api/tickets/` end to end, for a logged-in employee submitting a new ticket:

1. **`config/urls.py`** routes `/api/tickets/` → `include("apps.tickets.urls")`.
2. **`apps/tickets/urls.py`**'s router maps `POST /` (empty path within that include) → `InterventionViewSet`, `create` action.
3. DRF authenticates the request: `JWTAuthentication` decodes the `Authorization` header, resolves `request.user` to an `Employe` instance via `matricule`.
4. `InterventionViewSet.permission_classes` (`IsAuthenticated`, `IsOwnerOrITStaff`) run — `IsAuthenticated` passes since the user is logged in; `IsOwnerOrITStaff.has_object_permission` isn't invoked at all for `create` (there's no existing object yet — object-level checks only apply to detail actions like retrieve/update).
5. `get_serializer_class()` returns `InterventionCreateSerializer` because `self.action == "create"`.
6. DRF validates the request body against that serializer — only `description` and `equipement` are accepted; anything else in the body is silently ignored.
7. `perform_create()` runs, injecting `demandeur=self.request.user` and saving.
8. Model-level: `Intervention.__init__`/`save()` — no custom `save()` override here, so this is a plain insert. `date_demande` auto-populates via `auto_now_add=True`; `statut_ticket` defaults to `Statut.NOUVEAU`.
9. Response: the created object is re-serialized (DRF's default `create()` behavior re-serializes with the *same* serializer used for input by default, but since `InterventionCreateSerializer` only has two fields, note the response the client actually sees is minimal — this is a known asymmetry worth being aware of if the frontend expects the full ticket shape back immediately after creation, versus needing a follow-up `GET`).

---

## 10. Third-party packages — what each one is doing here

| Package | Role in this project |
|---|---|
| `djangorestframework` | The API framework itself — serializers, viewsets, routers, permissions |
| `djangorestframework-simplejwt` | JWT token issuing/verification (`/api/auth/login/`, `/api/auth/refresh/`) |
| `psycopg[binary]` | PostgreSQL driver Django's ORM uses to actually talk to Postgres |
| `django-filter` | Turns `filterset_fields` on a viewset into working `?field=value` query-string filtering |
| `django-cors-headers` | Allows a frontend running on a different origin (e.g. `localhost:5173`) to call this API from a browser |
| `django-smart-selects` | Live-filtered dropdowns: `Employe.bureau` chained to `affectation` (§4), and `Equipement.bureau` chained to a virtual, non-persisted `affectation` filter field that exists only in the Admin form (§5) — a deliberate use of the same mechanism for a field the model itself doesn't store |
| `django-extensions` (dev only) | Extra `manage.py` commands (e.g. `shell_plus`) — development convenience only |
| `gunicorn` (prod only) | The actual WSGI server process running Django in production, replacing `runserver` |
| `whitenoise` (prod only) | Serves collected static files (admin CSS/JS, DRF browsable-API assets) directly from Django in production without a separate nginx static mount |

---

## 11. Migrations — how schema changes actually reach the database

Nothing in `models.py` touches the real database until a migration exists **and** is applied. The two-step workflow used throughout this project:

```bash
docker compose exec backend python manage.py makemigrations <app>   # writes a new file under apps/<app>/migrations/
docker compose exec backend python manage.py migrate                # applies pending migration files to Postgres
```

`makemigrations` diffs the current model definitions against the migration history already on disk and generates a new numbered file describing the difference (`CreateModel`, `AddField`, `AlterField`, etc.) — it never touches the database itself. `migrate` is the step that actually runs SQL against Postgres. This is why changing a field (e.g. `Employe.bureau` from `OneToOneField` to `ChainedForeignKey`) always requires both commands, and why migration files must be committed to git — without them, a teammate's `migrate` has nothing to apply, even though the model code itself pulled correctly.

**A field going from nullable to required (e.g. `Equipement.bureau`) always triggers an interactive prompt**, even if zero existing rows actually have a null value — `makemigrations` decides this purely by comparing schema definitions, it doesn't peek at the actual data first. If you've already confirmed no row would violate the new constraint, option `1` (provide a one-off default) is safe to pick, since the default is never actually applied to any real row. **If this happens while running `makemigrations` across multiple apps in one command** (e.g. `makemigrations employees inventory tickets`), be aware that quitting the prompt (option `3`) aborts the *entire* command — every app's migration file, not just the one that triggered the prompt — which can leave the codebase referencing a field (or a model change) whose migration was silently never generated. Always re-run the full multi-app command from scratch after resolving a prompt, rather than assuming only the flagged app was affected.