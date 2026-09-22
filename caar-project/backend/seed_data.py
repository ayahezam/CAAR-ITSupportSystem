import os
import sys
import django

# Setup env vars for Postgres connection
os.environ.setdefault("POSTGRES_DB", "caar_db")
os.environ.setdefault("POSTGRES_USER", "postgres")
os.environ.setdefault("POSTGRES_PASSWORD", "mysecretpassword")
os.environ.setdefault("POSTGRES_HOST", "localhost")
os.environ.setdefault("POSTGRES_PORT", "5432")

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.dev")
django.setup()

from apps.employees.models import Employe, Poste, Affectation, Bureau
from apps.inventory.models import TypeEquipement, Equipement
from apps.tickets.models import Intervention
from django.utils import timezone

def seed():
    print("Seeding database with sample data...")

    # 1. Create Postes
    poste_admin, _ = Poste.objects.get_or_create(lib_poste="Administrateur DSI")
    poste_tech, _ = Poste.objects.get_or_create(lib_poste="Technicien Support IT")
    poste_emp, _ = Poste.objects.get_or_create(lib_poste="Chargé d'indemnisation")

    # 2. Create Affectations
    affectation_dsi, _ = Affectation.objects.get_or_create(
        lib_affectation="Direction des Systèmes d'Information (DSI)",
        type_affectation=Affectation.Type.DEPARTEMENT
    )
    affectation_agence, _ = Affectation.objects.get_or_create(
        lib_affectation="Agence Directe Alger-Centre",
        type_affectation=Affectation.Type.AGENCE_DIRECTE
    )

    # 3. Create Bureaux
    bureau_dsi, _ = Bureau.objects.get_or_create(
        nom_bureau="Bureau 204 (Helpdesk DSI)",
        affectation=affectation_dsi
    )
    bureau_agence, _ = Bureau.objects.get_or_create(
        nom_bureau="Bureau 12 (Agence Alger)",
        affectation=affectation_agence
    )

    # Update existing superuser / admin user if exists
    admin_user = Employe.objects.filter(is_superuser=True).first()
    if admin_user:
        admin_user.poste = poste_admin
        admin_user.affectation = affectation_dsi
        admin_user.bureau = bureau_dsi
        admin_user.save()
        print(f"Updated superuser: {admin_user.email_entreprise}")

    # 4. Create Equipment Types
    type_pc, _ = TypeEquipement.objects.get_or_create(
        nom_type="Ordinateur Portable",
        defaults={"champs_requis": ["ram", "cpu", "storage"]}
    )
    type_printer, _ = TypeEquipement.objects.get_or_create(
        nom_type="Imprimante Réseau",
        defaults={"champs_requis": ["ip_address", "color"]}
    )

    # 5. Create Equipments
    eq1, _ = Equipement.objects.get_or_create(
        num_inventaire="INV-2026-001",
        defaults={
            "designation": "Dell Latitude 5540 i7",
            "type_equipement": type_pc,
            "caracteristiques": {"ram": "16 Go", "cpu": "Intel i7 13th Gen", "storage": "512 Go SSD"},
            "bureau": bureau_dsi,
            "date_acquisition": "2025-01-15",
            "statut": "En service",
            "quantite": 1
        }
    )

    eq2, _ = Equipement.objects.get_or_create(
        num_inventaire="INV-2026-002",
        defaults={
            "designation": "Imprimante Multifonction HP LaserJet Pro",
            "type_equipement": type_printer,
            "caracteristiques": {"ip_address": "192.168.1.150", "color": "Oui"},
            "bureau": bureau_dsi,
            "date_acquisition": "2025-03-10",
            "statut": "En service",
            "quantite": 1
        }
    )

    # 6. Create Tickets
    if admin_user:
        ticket1, created1 = Intervention.objects.get_or_create(
            description="Écran d'ordinateur scintille et s'éteint fréquemment en cours d'utilisation.",
            demandeur=admin_user,
            defaults={
                "equipement": eq1,
                "statut_ticket": Intervention.Statut.NOUVEAU,
            }
        )

        ticket2, created2 = Intervention.objects.get_or_create(
            description="L'imprimante réseau affiche une erreur d'entraînement de papier et bourrage fréquent.",
            demandeur=admin_user,
            defaults={
                "equipement": eq2,
                "statut_ticket": Intervention.Statut.APPROUVE_CHEF,
                "date_validation_chef": timezone.now()
            }
        )

        ticket3, created3 = Intervention.objects.get_or_create(
            description="Demande d'installation de la suite logicielle VPN pour accès à distance.",
            demandeur=admin_user,
            defaults={
                "statut_ticket": Intervention.Statut.EN_COURS,
                "intervenant": admin_user,
                "date_assignation": timezone.now()
            }
        )

    print("Database successfully populated with sample data!")

if __name__ == "__main__":
    seed()
