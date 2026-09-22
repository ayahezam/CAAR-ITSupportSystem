from rest_framework import serializers

from .models import (
    Affectation,
    Bureau,
    Employe,
    HistoriqueAffectation,
    HistoriqueBureau,
    HistoriquePoste,
    Poste,
)


class PosteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Poste
        fields = ["code_poste", "lib_poste"]


class AffectationSerializer(serializers.ModelSerializer):
    chef_nom = serializers.SerializerMethodField()

    class Meta:
        model = Affectation
        fields = ["code_affectation", "lib_affectation", "type_affectation", "chef", "chef_nom"]

    def get_chef_nom(self, obj):
        return str(obj.chef) if obj.chef else None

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
            "bureau", "bureau_nom", "is_staff", "is_superuser",
        ]
        read_only_fields = ["matricule", "is_staff", "is_superuser"]

        def validate(self, attrs):
            affectation = attrs.get("affectation") or getattr(self.instance, "affectation", None)
            bureau = attrs.get("bureau") if "bureau" in attrs else getattr(self.instance, "bureau", None)
            if bureau and affectation and bureau.affectation_id != affectation.pk:
                raise serializers.ValidationError(
                    {"bureau": "Ce bureau appartient a une autre affectation que celle de l'employe."}
                )
            return attrs


class EmployeMeSerializer(EmployeSerializer):
    is_chef = serializers.SerializerMethodField()

    class Meta(EmployeSerializer.Meta):
        fields = EmployeSerializer.Meta.fields + ["is_chef"]

    def get_is_chef(self, obj):
        return obj.affectations_dirigees.exists()


class HistoriqueAffectationSerializer(serializers.ModelSerializer):
    employe_nom = serializers.SerializerMethodField()
    affectation_lib = serializers.CharField(source="affectation.lib_affectation", read_only=True)

    class Meta:
        model = HistoriqueAffectation
        fields = ["id", "employe", "employe_nom", "affectation", "affectation_lib", "date_affectation"]

    def get_employe_nom(self, obj):
        return str(obj.employe)


class HistoriquePosteSerializer(serializers.ModelSerializer):
    employe_nom = serializers.SerializerMethodField()
    poste_lib = serializers.CharField(source="poste.lib_poste", read_only=True)

    class Meta:
        model = HistoriquePoste
        fields = ["id", "employe", "employe_nom", "poste", "poste_lib", "date_poste"]

    def get_employe_nom(self, obj):
        return str(obj.employe)


class HistoriqueBureauSerializer(serializers.ModelSerializer):
    employe_nom = serializers.SerializerMethodField()
    bureau_nom = serializers.CharField(source="bureau.nom_bureau", read_only=True)

    class Meta:
        model = HistoriqueBureau
        fields = ["id", "employe", "employe_nom", "bureau", "bureau_nom", "date_bureau"]

    def get_employe_nom(self, obj):
        return str(obj.employe)
