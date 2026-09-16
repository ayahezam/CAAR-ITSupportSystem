from rest_framework import serializers

from .models import Equipement, TypeEquipement


class TypeEquipementSerializer(serializers.ModelSerializer):
    class Meta:
        model = TypeEquipement
        fields = ["code_type", "nom_type", "champs_requis"]


class EquipementSerializer(serializers.ModelSerializer):
    location_label = serializers.CharField(read_only=True)
    type_nom = serializers.CharField(source="type_equipement.nom_type", read_only=True)
    affectation_lib = serializers.CharField(source="bureau.affectation.lib_affectation", read_only=True)

    class Meta:
        model = Equipement
        fields = [
            "num_inventaire", "designation", "type_equipement", "type_nom",
            "caracteristiques", "bureau", "affectation_lib", "location_label",
            "date_acquisition", "statut", "quantite",
        ]

    def validate(self, attrs):
        type_eq = attrs.get("type_equipement") or getattr(self.instance, "type_equipement", None)
        caracteristiques = attrs.get("caracteristiques", getattr(self.instance, "caracteristiques", None))
        if type_eq:
            required = set(type_eq.champs_requis or [])
            provided = set((caracteristiques or {}).keys())
            missing = required - provided
            if missing:
                raise serializers.ValidationError(
                    {"caracteristiques": f"Missing required fields for this equipment type: {missing}"}
                )
        return attrs