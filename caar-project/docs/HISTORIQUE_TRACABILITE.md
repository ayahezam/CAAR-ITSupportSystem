# Historique & Traçabilité (History / Audit Trail)

This document describes the "Historique & Traçabilité" feature: how the
system tracks changes to an employee's assignment (affectation), job
position (poste) and office (bureau), how ticket lifecycles are traced, and
how IT staff and above can consult that history from the frontend.

## 1. What is tracked

| Change | Tracked since | Storage | Populated by |
|---|---|---|---|
| Employee's **affectation** (department/agency) | pre-existing | `historique_affectation` table (`HistoriqueAffectation` model) | `apps/employees/signals.py`, `pre_save` on `Employe` |
| Employee's **poste** (job position) | pre-existing | `historique_poste` table (`HistoriquePoste` model) | same signal |
| Employee's **bureau** (office/desk) | pre-existing | `historique_bureau` table (`HistoriqueBureau` model) | same signal |
| **Ticket lifecycle** (submitted → chef validation → assigned → resolved → closed) | pre-existing | timestamp columns directly on `Intervention` (`date_demande`, `date_validation_chef`, `date_assignation`, `date_resolution`, `date_cloture`) | set directly by the workflow actions in `apps/tickets/views.py` |

The three `Historique*` tables already existed and were already being
populated automatically by a `pre_save` signal every time an `Employe` row
changed — but until now that data was **only visible through Django Admin**.
Nothing outside `/admin/` (no REST endpoint, no frontend page) could read it.

## 2. What changed in this work

### Backend (additive only — no existing behavior touched)

New, read-only pieces were added to `apps/employees/`:

- **Serializers** (`apps/employees/serializers.py`): `HistoriqueAffectationSerializer`,
  `HistoriquePosteSerializer`, `HistoriqueBureauSerializer` — each exposes the
  raw row plus a human-readable label (`employe_nom`, `affectation_lib`/
  `poste_lib`/`bureau_nom`).
- **View** (`apps/employees/views.py`): `HistoriqueViewSet`, a `ViewSet` (not
  a `ModelViewSet` — there is no create/update/delete, this is a read-only
  audit log) whose `list()` action merges all three tables into a single
  chronological timeline (newest first), each entry shaped as:

  ```json
  {
    "type": "affectation" | "poste" | "bureau",
    "date": "2025-01-01",
    "employe": "EMP001",
    "employe_nom": "Amina Benali",
    "label": "Poste precedent : Technicien Support IT",
    "detail": { ... raw serialized row ... }
  }
  ```

- **URL**: registered at `GET /api/employees/history/`. Add
  `?employe=<matricule>` to scope it to one employee's own history.
- **Permission**: gated by `IsITStaff` (`apps/common/permissions.py`), i.e.
  `request.user.is_staff` — every IT technician and the IT manager
  (`is_superuser` implies staff-level access in practice) can read it;
  regular employees and chefs cannot.

No models, migrations, existing serializers/views/URLs, or permission
classes were modified — only new, additive, read-only code was introduced.

Ticket lifecycle history required **no backend change at all**: the
`InterventionSerializer` already returned every workflow timestamp field,
so the frontend timeline for tickets is built purely from existing data.

### Frontend

- `src/services/api.js`: new `historyAPI.getEmployeeHistory(matricule?)`
  wrapper for the endpoint above.
- `src/pages/HistoryPage.jsx`: new page with two tabs:
  1. **"Affectations, Postes & Bureaux"** — the merged employee-assignment
     timeline from `historyAPI`, with a free-text employee search and a
     type filter (Tous / Affectations / Postes / Bureaux).
  2. **"Cycle de vie des Tickets"** — every ticket rendered as a collapsible
     row; expanding it shows a step-by-step timeline (submitted → chef
     validation → assignment → resolution → closure, or the rejection step
     when applicable) built from the ticket's existing timestamp fields.
- `src/components/Sidebar.jsx`: new "Historique & Traçabilité" nav entry,
  shown in the same "Administration DSI" section as "Parc IT (Inventaire)"
  — i.e. visible to IT staff and the IT manager, not to regular employees
  or chefs.
- `src/App.jsx`: new route `/history`, guarded by the existing
  `ProtectedRoute requireStaff` pattern (same access rule used for the
  inventory page).

## 3. Access control summary

"IT people and above" maps onto the existing role model (there is no
dedicated `role` field in this codebase — see `apps/common/permissions.py`):

- `is_staff = True` → IT technician — **can** view `/history`.
- `is_superuser = True` → IT manager (superset of staff in practice) —
  **can** view `/history`.
- Everyone else (regular employees, chefs) — cannot see the nav link and
  are redirected away from `/history` and rejected with `403` by the API
  if they call it directly.

## 4. Extending this later

If a similar audit trail is ever needed for other entities (e.g. equipment
reassignment, ticket edits beyond the current workflow fields, or
organizational-structure edits like renaming a bureau), the pattern to
follow is the same: add an explicit `Historique*`/log model (or adopt
`django-simple-history` if broader coverage is needed later), populate it
via a `pre_save`/`post_save` signal or in the relevant view action, expose
it through a read-only `ViewSet` gated by `IsITStaff`/`IsITManager`, and
surface it as another tab on this same History page.
