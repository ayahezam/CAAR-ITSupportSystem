from rest_framework import permissions, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.permissions import IsITManager

from .models import Affectation, Bureau, Employe, Poste
from .serializers import (
    AffectationSerializer,
    BureauSerializer,
    EmployeMeSerializer,
    EmployeSerializer,
    PosteSerializer,
)


class PosteViewSet(viewsets.ModelViewSet):
    queryset = Poste.objects.all()
    serializer_class = PosteSerializer
    permission_classes = [IsITManager]


class AffectationViewSet(viewsets.ModelViewSet):
    queryset = Affectation.objects.all()
    serializer_class = AffectationSerializer
    permission_classes = [IsITManager]


class BureauViewSet(viewsets.ModelViewSet):
    queryset = Bureau.objects.all()
    serializer_class = BureauSerializer
    permission_classes = [IsITManager]


class EmployeViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Employees are managed through Django Admin for now (HR data isn't
    self-service). This viewset only exposes read access plus the /me/
    endpoint every authenticated user needs for their own profile.
    """
    queryset = Employe.objects.select_related("poste", "affectation", "bureau")
    serializer_class = EmployeSerializer
    permission_classes = [IsITManager]

    @action(detail=False, methods=["get"], permission_classes=[permissions.IsAuthenticated])
    def me(self, request):
        serializer = EmployeMeSerializer(request.user)
        return Response(serializer.data)
