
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
* **Database:** PostgreSQL
* **Containerization:** Docker + Docker Compose
* **Version Control:** Git + GitHub
* **Frontend:** Separate frontend application (planned)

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
├── frontend/               # Frontend application
│
├── docker-compose.yml
├── docker-compose.override.yml
├── docker-compose.prod.yml
├── .env.example
├── .gitignore
├── .gitattributes
└── README.md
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

Copy the example environment file:

```bash
cp .env.example .env
```

Edit `.env` and configure the local credentials.

### Start the project

```bash
docker compose up --build
```

The backend will be available at:

```text
http://localhost:8000
```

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

The backend exposes a REST API through Django REST Framework.


The API will implement authentication, role-based permissions, validation, and intervention workflow rules.

## Git Workflow

The project uses a branch-based workflow:

```text
main
  │
  └── dev
       │
       ├── feat/employe-auth
       ├── feat/tickets-api
       ├── feat/inventory
       └── ...
```

* `main` — stable, deployable version
* `dev` — integration/development branch
* `feat/*` — individual features

Feature branches should be merged into `dev` after review and testing.

## Production

The application is intended to eventually run on the company's server using Docker.

The planned production architecture is:

```text
Internet
   │
   ▼
 Nginx
   │
   ▼
Django + Gunicorn
   │
   ▼
PostgreSQL
```

PostgreSQL will remain internal to the Docker network and should not be directly exposed to the internet.

The step-by-step procedure for the company server is in
[documentation/DEPLOY_UBUNTU.md](documentation/DEPLOY_UBUNTU.md).

## Status
 **Under development**

