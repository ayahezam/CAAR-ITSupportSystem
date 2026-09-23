from rest_framework import serializers

from apps.employees.models import Employe
from apps.inventory.models import Equipement

from .models import Intervention


class InterventionSerializer(serializers.ModelSerializer):
    demandeur_nom = serializers.SerializerMethodField()
    intervenant_nom = serializers.SerializerMethodField()
    statut_display = serializers.CharField(source="get_statut_ticket_display", read_only=True)

    def get_demandeur_nom(self, obj):
        return str(obj.demandeur) if obj.demandeur else None

    def get_intervenant_nom(self, obj):
        return str(obj.intervenant) if obj.intervenant else None

    class Meta:
        model = Intervention
        fields = [
            "id", "demandeur", "demandeur_nom", "equipement", "description",
            "statut_ticket", "statut_display", "intervenant", "intervenant_nom",
            "date_demande", "date_validation_chef", "commentaire_chef",
            "date_assignation", "date_resolution", "date_cloture", "rapport_final",
        ]
        read_only_fields = [
            "statut_ticket", "intervenant", "date_demande", "date_validation_chef",
            "commentaire_chef", "date_assignation", "date_resolution", "date_cloture",
        ]


class InterventionCreateSerializer(serializers.ModelSerializer):
    """What an employee (demandeur) is allowed to submit -- just the problem.

    equipement is restricted to items belonging to the requester's own affectation
    (via the equipment's bureau), both in the choices offered and as a hard
    validation check that's the actual backend source of truth.
    """

    class Meta:
        model = Intervention
        fields = ["equipement", "description"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if user is not None and getattr(user, "affectation_id", None):
            self.fields["equipement"].queryset = Equipement.objects.filter(
                bureau__affectation_id=user.affectation_id
            )
        else:
            self.fields["equipement"].queryset = Equipement.objects.none()

    def validate_equipement(self, value):
        if value is None:
            return value
        user = self.context["request"].user
        if value.affectation_id != user.affectation_id:
            raise serializers.ValidationError(
                "Vous ne pouvez signaler un probleme que sur un equipement de votre propre affectation."
            )
        return value


class AssignSerializer(serializers.Serializer):
    intervenant = serializers.PrimaryKeyRelatedField(queryset=Employe.objects.filter(is_staff=True))


class ResolveSerializer(serializers.Serializer):
    rapport_final = serializers.CharField(required=False, allow_blank=True)


class ChefRejectSerializer(serializers.Serializer):
    commentaire = serializers.CharField(required=False, allow_blank=True)