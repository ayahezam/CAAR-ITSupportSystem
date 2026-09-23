import os
import django

os.environ.setdefault("POSTGRES_DB", "caar_db")
os.environ.setdefault("POSTGRES_USER", "postgres")
os.environ.setdefault("POSTGRES_PASSWORD", "mysecretpassword")
os.environ.setdefault("POSTGRES_HOST", "localhost")
os.environ.setdefault("POSTGRES_PORT", "5432")
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.dev")
django.setup()

from apps.employees.models import Employe, Poste, Affectation, Bureau

def create():
    # Admin
    admin = Employe.objects.filter(is_superuser=True).first()
    if admin:
        admin.set_password("admin1234")
        admin.save()
        print(f"Admin User: {admin.email_entreprise} | Password: admin1234")

    # Get DSI affectation
    aff_dsi = Affectation.objects.filter(type_affectation=Affectation.Type.DEPARTEMENT).first()
    bureau_tech, _ = Bureau.objects.get_or_create(nom_bureau="Bureau 205 (Atelier IT)", affectation=aff_dsi)
    bureau_chef, _ = Bureau.objects.get_or_create(nom_bureau="Bureau 201 (Chef DSI)", affectation=aff_dsi)
    
    p_tech = Poste.objects.filter(lib_poste="Technicien Support IT").first()
    p_chef = Poste.objects.filter(lib_poste="Administrateur DSI").first()

    # Technician
    tech, _ = Employe.objects.get_or_create(
        matricule="EMP002",
        defaults={
            "email_entreprise": "technicien@caar.dz",
            "nom": "Taleb",
            "prenom": "Karim",
            "is_staff": True,
            "poste": p_tech,
            "affectation": aff_dsi,
            "bureau": bureau_tech,
        }
    )
    tech.set_password("admin1234")
    tech.save()
    print("Technician User: technicien@caar.dz | Password: admin1234")

    # Chef
    chef, _ = Employe.objects.get_or_create(
        matricule="EMP003",
        defaults={
            "email_entreprise": "chef@caar.dz",
            "nom": "Benali",
            "prenom": "Amina",
            "is_staff": False,
            "poste": p_chef,
            "affectation": aff_dsi,
            "bureau": bureau_chef,
        }
    )
    chef.set_password("admin1234")
    chef.save()

    if aff_dsi and not aff_dsi.chef:
        aff_dsi.chef = chef
        aff_dsi.save()

    print("Chef User: chef@caar.dz | Password: admin1234")

if __name__ == "__main__":
    create()
