# CAAR — Intervention System

Internal IT helpdesk: employees submit intervention tickets, the IT department
triages, assigns, resolves, and closes them.

Stack: PostgreSQL 18 + Django/DRF + Docker, cross-platform (Linux/Windows) team.

## Getting started

```bash
git clone <repo-url>
cd caar-project
cp .env.example .env      # then fill in real secrets locally, never commit .env
docker compose up --build
```

This starts two containers: `db` (PostgreSQL) and `backend` (Django, on
http://localhost:8000). The database schema is created via Django migrations,
not raw SQL — see `backend/apps/*/models.py`.

First-time setup, in a second terminal:

```bash
docker compose exec backend python manage.py makemigrations
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py createsuperuser
```

Then visit http://localhost:8000/admin/.

## Project layout

- `backend/config/` — Django settings (split into `base` / `dev` / `prod`), root urls
- `backend/apps/employees/` — `Employe` (custom auth user), `Poste`, `Affectation`,
  `Bureau`, and the `historique_*` audit-trail tables
- `backend/apps/inventory/` — `TypeEquipement` and `Equipement` (JSONB specs)
- `backend/apps/tickets/` — `Intervention`, the core ticket workflow
- `backend/apps/common/` — shared permissions and pagination
- `frontend/` — placeholder, own Dockerfile once the frontend work starts

## Notes for the Windows teammate

Everything runs inside Docker, so there's no need to install PostgreSQL or
Python locally. `.gitattributes` forces LF line endings on all text files so
`entrypoint.sh` doesn't break when checked out on Windows.

## Production

`docker-compose.prod.yml` adds an nginx reverse proxy and drops the database's
exposed port entirely — the database should never be reachable from outside
the Docker network on the company server:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build -d
```
