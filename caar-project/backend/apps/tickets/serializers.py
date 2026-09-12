from rest_framework import serializers

from apps.employees.models import Employe

from .models import Intervention


class InterventionSerializer(serializers.ModelSerializer):
    demandeur_nom = serializers.CharField(source="demandeur.__str__", read_only=True)
    intervenant_nom = serializers.CharField(source="intervenant.__str__", read_only=True)
    statut_display = serializers.CharField(source="get_statut_ticket_display", read_only=True)

    class Meta:
        model = Intervention
        fields = [
            "id", "demandeur", "demandeur_nom", "equipement", "description",
            "statut_ticket", "statut_display", "intervenant", "intervenant_nom",
            "date_demande", "date_assignation", "date_resolution", "date_cloture",
            "rapport_final",
        ]
        read_only_fields = [
            "statut_ticket", "intervenant", "date_demande",
            "date_assignation", "date_resolution", "date_cloture",
        ]


class InterventionCreateSerializer(serializers.ModelSerializer):
    """What an employee (demandeur) is allowed to submit -- just the problem."""

    class Meta:
        model = Intervention
        fields = ["equipement", "description"]


class AssignSerializer(serializers.Serializer):
    intervenant = serializers.PrimaryKeyRelatedField(queryset=Employe.objects.filter(is_staff=True))


class ResolveSerializer(serializers.Serializer):
    rapport_final = serializers.CharField(required=False, allow_blank=True)
