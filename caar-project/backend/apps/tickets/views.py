from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import permissions, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.response import Response

from apps.common.permissions import IsChefOfDemandeur, IsITManager, IsOwnerOrITStaff

from . import llm
from .models import Intervention
from .serializers import (
    AssignSerializer,
    CancelSerializer,
    ChefRejectSerializer,
    ClarifyQuestionsSerializer,
    InterventionCreateSerializer,
    InterventionSerializer,
    ResolveSerializer,
)


class InterventionViewSet(viewsets.ModelViewSet):
    """
    Demandeur: sees/creates their own tickets.
    Chef (Affectation.chef): additionally sees NOUVEAU tickets from employees in
      the affectation(s) they head, and is the only one who can validate/reject them.
    IT staff (is_staff): sees every ticket that has cleared chef approval (i.e.
      everything except NOUVEAU), can move it through demarrer/resoudre. A
      ticket still awaiting its chef's decision is the chef's business, not
      IT's -- it stays out of IT's queue until approved (or visible to IT
      staff who are themselves that chef, via the demandeur/led-affectation
      branch below).
    IT manager (is_superuser): the only one who can assigner/cloturer.
    """

    serializer_class = InterventionSerializer
    permission_classes = [permissions.IsAuthenticated, IsOwnerOrITStaff]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["statut_ticket", "intervenant", "equipement"]

    def get_queryset(self):
        qs = Intervention.objects.select_related("demandeur", "intervenant", "equipement", "equipement__type_equipement")
        user = self.request.user

        own_scope = Q(demandeur=user)
        led_affectation_ids = list(user.affectations_dirigees.values_list("pk", flat=True))
        if led_affectation_ids:
            own_scope |= Q(demandeur__affectation_id__in=led_affectation_ids)

        if user.is_staff:
            # A ticket still awaiting its chef's decision isn't IT's to see yet,
            # unless it's their own submission or one they'd see anyway as a chef.
            return qs.filter(~Q(statut_ticket=Intervention.Statut.NOUVEAU) | own_scope)

        return qs.filter(own_scope)

    def get_serializer_class(self):
        if self.action == "create":
            return InterventionCreateSerializer
        return InterventionSerializer

    def perform_create(self, serializer):
        ticket = serializer.save(demandeur=self.request.user)
        self._generate_ai_recommendation(ticket)

    def destroy(self, request, *args, **kwargs):
        """
        A demandeur can delete their own ticket outright, but only while it's
        still NOUVEAU -- nobody has acted on it yet, so there's nothing to
        justify. Once a chef has approved it, use /cancel/ (with a
        justification) instead. IT staff never delete tickets through this
        endpoint (nothing in the frontend does either).
        """
        ticket = self.get_object()
        if ticket.demandeur_id != request.user.pk:
            raise DRFValidationError("Vous ne pouvez supprimer que vos propres demandes.")
        if ticket.statut_ticket != Intervention.Statut.NOUVEAU:
            raise DRFValidationError(
                "Seule une demande pas encore traitee par le chef peut etre supprimee. "
                "Utilisez l'annulation (avec justification) pour une demande deja approuvee."
            )
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def cancel(self, request, pk=None):
        """
        A demandeur can pull their own ticket after it's been approved, but
        must justify why (unlike a same-day NOUVEAU delete, this one already
        consumed a chef's or a technician's time).
        """
        ticket = self.get_object()
        if ticket.demandeur_id != request.user.pk:
            raise DRFValidationError("Vous ne pouvez annuler que vos propres demandes.")
        serializer = CancelSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            ticket.annuler(serializer.validated_data["justification"])
        except DjangoValidationError as exc:
            raise DRFValidationError(exc.message) from exc
        return Response(InterventionSerializer(ticket).data)

    def _generate_ai_recommendation(self, ticket):
        """
        Best-effort: write ticket.analyse_ia with the LLM's analysis. When
        equipment is linked, this includes the deterministic repair-vs-
        replace verdict -- but that verdict only covers hardware wear, so
        it's passed as context, not a precondition: a software/security
        issue with no equipment linked (or one that doesn't match the
        verdict) still gets an AI opinion, just without the costed
        hardware calculation (see llm.generate_recommendation_narrative).
        Never raises -- a Groq failure just leaves analyse_ia null, same as
        when it's not configured at all.
        """
        try:
            deterministic = ticket.equipement.repair_or_replace_recommendation() if ticket.equipement_id else None
            narrative = llm.generate_recommendation_narrative(
                ticket.description,
                ticket.details_supplementaires,
                str(ticket.equipement) if ticket.equipement_id else None,
                deterministic,
            )
        except Exception:
            narrative = None
        if narrative:
            ticket.analyse_ia = narrative
            ticket.save(update_fields=["analyse_ia"])

    @action(detail=False, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def clarify(self, request):
        """
        Up to 3 AI-generated clarifying questions about a problem
        description, asked *before* the ticket is created (the employee
        answers them in the same submission form). Returns an empty list
        if the LLM isn't configured or fails -- submission works either way.
        """
        serializer = ClarifyQuestionsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        equipement = serializer.validated_data.get("equipement")
        questions = llm.generate_clarifying_questions(
            serializer.validated_data["description"],
            str(equipement) if equipement else None,
        )
        return Response({"questions": questions})

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated, IsChefOfDemandeur])
    def validate_chef(self, request, pk=None):
        ticket = self.get_object()
        try:
            ticket.valider_par_chef()
        except DjangoValidationError as exc:
            raise DRFValidationError(exc.message) from exc
        return Response(InterventionSerializer(ticket).data)

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated, IsChefOfDemandeur])
    def reject_chef(self, request, pk=None):
        ticket = self.get_object()
        serializer = ChefRejectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            ticket.rejeter_par_chef(serializer.validated_data.get("commentaire", ""))
        except DjangoValidationError as exc:
            raise DRFValidationError(exc.message) from exc
        return Response(InterventionSerializer(ticket).data)

    @action(detail=True, methods=["post"], permission_classes=[IsITManager])
    def assign(self, request, pk=None):
        ticket = self.get_object()
        serializer = AssignSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            ticket.assigner(serializer.validated_data["intervenant"])
        except DjangoValidationError as exc:
            raise DRFValidationError(exc.message) from exc
        return Response(InterventionSerializer(ticket).data)

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def start(self, request, pk=None):
        ticket = self.get_object()
        if ticket.intervenant_id != request.user.pk:
            raise DRFValidationError("Only the assigned technician can start this ticket.")
        try:
            ticket.demarrer()
        except DjangoValidationError as exc:
            raise DRFValidationError(exc.message) from exc
        return Response(InterventionSerializer(ticket).data)

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def resolve(self, request, pk=None):
        ticket = self.get_object()
        if ticket.intervenant_id != request.user.pk:
            raise DRFValidationError("Only the assigned technician can resolve this ticket.")
        serializer = ResolveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            ticket.resoudre(serializer.validated_data.get("rapport_final", ""))
        except DjangoValidationError as exc:
            raise DRFValidationError(exc.message) from exc
        return Response(InterventionSerializer(ticket).data)

    @action(detail=True, methods=["post"], permission_classes=[IsITManager])
    def close(self, request, pk=None):
        ticket = self.get_object()
        try:
            ticket.cloturer()
        except DjangoValidationError as exc:
            raise DRFValidationError(exc.message) from exc
        return Response(InterventionSerializer(ticket).data)