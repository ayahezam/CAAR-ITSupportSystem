from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import permissions, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.response import Response

from apps.common.permissions import IsChefOfDemandeur, IsITManager, IsOwnerOrITStaff

from .models import Intervention
from .serializers import (
    AssignSerializer,
    ChefRejectSerializer,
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
        qs = Intervention.objects.select_related("demandeur", "intervenant", "equipement")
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
        serializer.save(demandeur=self.request.user)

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