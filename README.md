
CAAR IT intervention and ticket management system for reporting, tracking, and resolving employee issues. Built with Django, PostgreSQL, Docker, and Django REST Framework.


## Overview

The system provides a centralized platform where:

* Employees can report IT problems and track their interventions.
* IT technicians can view and manage assigned interventions.
* IT managers can assign interventions, monitor their progress, verify resolutions, and close tickets.
* Company equipment and employee information can be managed centrally.

The intervention workflow is:

```text
Nouveau → Assigné → En cours → À vérifier → Clôturé
```

## Tech Stack

* **Backend:** Django + Django REST Framework
* **Frontend:** React 19 + Vite (SPA, served by nginx in production)
* **Database:** PostgreSQL
* **Containerization:** Docker + Docker Compose
* **Version Control:** Git + GitHub

The project uses Docker to provide a consistent development environment across Linux and Windows machines and to reduce compatibility issues when deploying to the company server.

## Project Structure

```text
caar-project/
│
├── backend/
│   ├── config/             # Django project configuration
│   ├── apps/
│   │   ├── employees/      # Employees and organizational data
│   │   ├── inventory/      # Equipment and inventory
│   │   ├── tickets/        # IT interventions and workflow
│   │   └── common/         # Shared functionality
│   ├── manage.py
│   ├── requirements/
│   ├── Dockerfile
│   └── entrypoint.sh
│
├── frontend/               # React SPA (Vite); built into the nginx image for prod
│
├── nginx/                  # Builds the frontend and reverse-proxies the API
│
├── docker-compose.yml
├── docker-compose.override.yml
├── docker-compose.prod.yml
├── .env.example
├── .gitignore
├── .gitattributes
└── README.md

documentation/
├── DEPLOY_UBUNTU.md        # Step-by-step deployment to the company server
└── backend.md              # How the backend code works
```


## Getting Started

### Prerequisites

Install:

* Git
* Docker
* Docker Compose

No local PostgreSQL installation is required for the project because PostgreSQL runs inside Docker.

### Clone the repository
via https
```bash
git  clone https://github.com/ayahezam/CAAR-ITSupportSystem
```


via ssh
```bash
git clone git@github.com:ayahezam/CAAR-ITSupportSystem.git
```

### Configure environment variables

Everything runs from `caar-project/`, which is where the compose files and the
env template live:

```bash
cd caar-project
cp .env.example .env
```

Edit `.env` and configure the local credentials.

### Start the project

```bash
docker compose up --build
```

This starts the database and the Django backend (gunicorn-equivalent dev server
on port 8000):

```text
http://localhost:8000
```

The React app runs separately in development, with hot reload:

```bash
cd frontend
npm install
npm run dev
```

```text
http://localhost:5173
```

It talks to the backend on port 8000 — `CORS_ALLOWED_ORIGINS` in `.env` already
allows that origin. In production this is not needed: nginx serves both from one
origin, so there is a single server on port 80 and nothing to run locally.

### Create a Django superuser

In another terminal:

```bash
docker compose exec backend python manage.py createsuperuser
```

The Django administration interface will then be available at:

```text
http://localhost:8000/admin/
```

## Development

The project is designed so that all developers use the same Docker-based environment.

After cloning the repository, the basic workflow is:

```bash
cd caar-project
docker compose up --build
```

To stop the containers:

```bash
docker compose down
```

To run Django management commands:

```bash
docker compose exec backend python manage.py <command>
```



## Database

The project uses PostgreSQL 18.6.

The PostgreSQL database runs as a Docker service and uses a persistent Docker volume so that database data is preserved when the containers are stopped.

Django models and migrations are used to manage the database schema.

## API

The backend exposes a REST API through Django REST Framework, implemented under
`/api/`: JWT login (`/api/auth/login/`, `/api/auth/refresh/`), Google sign-in
(`/api/auth/google/`), and the employees, inventory and tickets endpoints. It
carries role-based permissions, input validation, and the intervention workflow
rules. How the pieces fit together is documented in
[documentation/backend.md](documentation/backend.md).

## Git Workflow

The project uses a branch-based workflow:

```text
main
  │
  └── backend              # current integration branch
       │
       ├── feat/employe-auth
       ├── feat/tickets-api
       ├── feat/inventory
       └── ...
```

* `main` — stable, deployable version
* `backend` — the branch the server is deployed from
* `feat/*` — individual features

Feature branches should be merged into `backend` after review and testing.

## Production

The application runs on the company's server using Docker:

```text
Internet
   │
   ▼
 Nginx                   # serves the React app, proxies the API
   │
   ▼
 Django + Gunicorn
   │
   ▼
 PostgreSQL
```

PostgreSQL stays internal to the Docker network and is not exposed to the
internet; only nginx publishes ports.

The step-by-step procedure is in
[documentation/DEPLOY_UBUNTU.md](documentation/DEPLOY_UBUNTU.md).


## Status
 **Under development**

