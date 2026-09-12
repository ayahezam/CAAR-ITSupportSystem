# CAAR-ITSupportSystem

CAAR IT intervention and ticket management system for reporting, tracking, and resolving employee issues.

## Project structure

The repository now uses the requested scaffold rooted at `caar-project/`:

- `backend/` for Django config, apps, requirements, Dockerfile, and entrypoint.
- `frontend/` reserved as a placeholder for future React/Vue work.
- Docker compose files for base/dev/prod workflows.

## Quick start

1. Copy environment template:
   ```bash
   cp .env.example .env
   ```
2. Start development stack:
   ```bash
   cd caar-project
   docker compose up --build
   ```
3. Backend runs on `http://localhost:8000` (dev override).
