from rest_framework import serializers

from .models import Affectation, Bureau, Employe, Poste


class PosteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Poste
        fields = ["code_poste", "lib_poste"]


class AffectationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Affectation
        fields = ["code_affectation", "lib_affectation", "type_affectation"]


class BureauSerializer(serializers.ModelSerializer):
    class Meta:
        model = Bureau
        fields = ["code_bureau", "nom_bureau", "affectation"]


class EmployeSerializer(serializers.ModelSerializer):
    poste_lib = serializers.CharField(source="poste.lib_poste", read_only=True)
    affectation_lib = serializers.CharField(source="affectation.lib_affectation", read_only=True)
    bureau_nom = serializers.CharField(source="bureau.nom_bureau", read_only=True)

    class Meta:
        model = Employe
        fields = [
            "matricule", "email_entreprise", "nom", "prenom", "statut",
            "poste", "poste_lib", "affectation", "affectation_lib",
            "bureau", "bureau_nom", "is_staff",
        ]
        read_only_fields = ["matricule", "is_staff"]


class EmployeMeSerializer(EmployeSerializer):
    """Same shape, used for GET /employees/me/ -- kept separate so it's easy
    to expose extra self-service fields later without touching the admin-facing one."""
    pass
