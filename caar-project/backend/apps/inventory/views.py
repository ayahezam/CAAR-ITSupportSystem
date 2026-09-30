from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import permissions, viewsets

from apps.common.permissions import IsITStaff

from .models import Equipement, TypeEquipement
from .serializers import EquipementSerializer, TypeEquipementSerializer


class TypeEquipementViewSet(viewsets.ModelViewSet):
    queryset = TypeEquipement.objects.all()
    serializer_class = TypeEquipementSerializer
    permission_classes = [IsITStaff]


class EquipementViewSet(viewsets.ModelViewSet):
    """
    Any authenticated employee can browse/select equipment belonging to
    their own affectation -- needed to link equipment when submitting a
    ticket (see CreateTicketModal.jsx). IT staff/manager can additionally
    see and manage every agency's equipment, from the Inventory page.
    """

    serializer_class = EquipementSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["statut", "type_equipement", "bureau", "bureau__affectation"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [permissions.IsAuthenticated()]
        return [IsITStaff()]

    def get_queryset(self):
        qs = Equipement.objects.select_related("type_equipement", "bureau", "bureau__affectation")
        user = self.request.user
        if user.is_staff:
            return qs
        return qs.filter(bureau__affectation_id=user.affectation_id)