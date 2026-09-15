from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import viewsets

from apps.common.permissions import IsITStaff

from .models import Equipement, TypeEquipement
from .serializers import EquipementSerializer, TypeEquipementSerializer


class TypeEquipementViewSet(viewsets.ModelViewSet):
    queryset = TypeEquipement.objects.all()
    serializer_class = TypeEquipementSerializer
    permission_classes = [IsITStaff]


class EquipementViewSet(viewsets.ModelViewSet):
    queryset = Equipement.objects.select_related("type_equipement", "bureau", "bureau__affectation")
    serializer_class = EquipementSerializer
    permission_classes = [IsITStaff]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["statut", "type_equipement", "bureau", "bureau__affectation"]