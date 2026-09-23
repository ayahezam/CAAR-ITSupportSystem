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
    aff = Affectation.objects.get(lib_affectation="Agence Directe Alger-Centre")

    bureau_chef, _ = Bureau.objects.get_or_create(
        nom_bureau="Bureau 12 (Agence Alger)", affectation=aff
    )
    poste_chef, _ = Poste.objects.get_or_create(lib_poste="Chef d'Agence")

    chef, _ = Employe.objects.get_or_create(
        matricule="EMP004",
        defaults={
            "email_entreprise": "chef.agence@caar.dz",
            "nom": "Haddad",
            "prenom": "Sofiane",
            "is_staff": False,
            "poste": poste_chef,
            "affectation": aff,
            "bureau": bureau_chef,
        },
    )
    chef.set_password("admin1234")
    chef.save()

    aff.chef = chef
    aff.save()

    print(f"Chef User: {chef.email_entreprise} | Password: admin1234")
    print(f"Leads: {aff.lib_affectation} (code {aff.pk})")


if __name__ == "__main__":
    create()
