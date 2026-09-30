from rest_framework import serializers

from apps.employees.models import Employe
from apps.inventory.models import Equipement

from .models import Intervention


class InterventionSerializer(serializers.ModelSerializer):
    demandeur_nom = serializers.SerializerMethodField()
    intervenant_nom = serializers.SerializerMethodField()
    statut_display = serializers.CharField(source="get_statut_ticket_display", read_only=True)
    recommandation = serializers.SerializerMethodField()

    def get_demandeur_nom(self, obj):
        return str(obj.demandeur) if obj.demandeur else None

    def get_intervenant_nom(self, obj):
        return str(obj.intervenant) if obj.intervenant else None

    def get_recommandation(self, obj):
        # Repair-vs-replace call for IT, shown in the ticket detail popup.
        # No equipment linked to this ticket -> nothing to recommend on.
        if not obj.equipement_id:
            return None
        return obj.equipement.repair_or_replace_recommendation()

    class Meta:
        model = Intervention
        fields = [
            "id", "demandeur", "demandeur_nom", "equipement", "description",
            "statut_ticket", "statut_display", "intervenant", "intervenant_nom",
            "date_demande", "date_validation_chef", "commentaire_chef",
            "date_assignation", "date_resolution", "date_cloture", "rapport_final",
            "recommandation", "details_supplementaires", "analyse_ia",
            "date_annulation", "justification_annulation",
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

    details_supplementaires = serializers.JSONField(required=False, allow_null=True)

    class Meta:
        model = Intervention
        fields = ["equipement", "description", "details_supplementaires"]

    def validate_details_supplementaires(self, value):
        if value in (None, ""):
            return None
        if not isinstance(value, list) or len(value) > 3:
            raise serializers.ValidationError("Au maximum 3 reponses aux questions de clarification.")
        for item in value:
            if not isinstance(item, dict) or "question" not in item or "answer" not in item:
                raise serializers.ValidationError('Chaque entree doit avoir la forme {"question": ..., "answer": ...}.')
        return value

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


class ClarifyQuestionsSerializer(serializers.Serializer):
    description = serializers.CharField()
    equipement = serializers.PrimaryKeyRelatedField(queryset=Equipement.objects.all(), required=False, allow_null=True)


class AssignSerializer(serializers.Serializer):
    intervenant = serializers.PrimaryKeyRelatedField(queryset=Employe.objects.filter(is_staff=True))


class ResolveSerializer(serializers.Serializer):
    rapport_final = serializers.CharField(required=False, allow_blank=True)


class ChefRejectSerializer(serializers.Serializer):
    commentaire = serializers.CharField(required=False, allow_blank=True)


class CancelSerializer(serializers.Serializer):
    justification = serializers.CharField(allow_blank=False)