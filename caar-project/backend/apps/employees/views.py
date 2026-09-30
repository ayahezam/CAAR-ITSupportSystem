from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from apps.common.permissions import IsITManager, IsITStaff
from apps.common.validators import validate_email_domain

from .models import (
    Affectation,
    Bureau,
    Employe,
    HistoriqueAffectation,
    HistoriqueBureau,
    HistoriquePoste,
    Poste,
)
from .serializers import (
    AffectationSerializer,
    BureauSerializer,
    EmployeMeSerializer,
    EmployeSerializer,
    HistoriqueAffectationSerializer,
    HistoriqueBureauSerializer,
    HistoriquePosteSerializer,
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


class HistoriqueViewSet(viewsets.ViewSet):
    """
    Read-only, IT-staff-and-above view of employee assignment history
    (poste/affectation/bureau changes), sourced from the historique_* tables
    that apps.employees.signals already populates on every Employe save.

    GET /employees/history/            -> combined timeline, newest first
    GET /employees/history/?employe=X  -> timeline for a single employee (matricule)
    """

    permission_classes = [IsITStaff]

    def list(self, request):
        employe = request.query_params.get("employe")

        affectations = HistoriqueAffectation.objects.select_related("employe", "affectation")
        postes = HistoriquePoste.objects.select_related("employe", "poste")
        bureaux = HistoriqueBureau.objects.select_related("employe", "bureau")

        if employe:
            affectations = affectations.filter(employe_id=employe)
            postes = postes.filter(employe_id=employe)
            bureaux = bureaux.filter(employe_id=employe)

        entries = [
            {
                "type": "affectation",
                "date": row["date_affectation"],
                "employe": row["employe"],
                "employe_nom": row["employe_nom"],
                "label": f"Affectation precedente : {row['affectation_lib']}",
                "detail": row,
            }
            for row in HistoriqueAffectationSerializer(affectations, many=True).data
        ] + [
            {
                "type": "poste",
                "date": row["date_poste"],
                "employe": row["employe"],
                "employe_nom": row["employe_nom"],
                "label": f"Poste precedent : {row['poste_lib']}",
                "detail": row,
            }
            for row in HistoriquePosteSerializer(postes, many=True).data
        ] + [
            {
                "type": "bureau",
                "date": row["date_bureau"],
                "employe": row["employe"],
                "employe_nom": row["employe_nom"],
                "label": f"Bureau precedent : {row['bureau_nom']}",
                "detail": row,
            }
            for row in HistoriqueBureauSerializer(bureaux, many=True).data
        ]

        entries.sort(key=lambda e: e["date"], reverse=True)
        return Response(entries)


class CaarTokenObtainPairView(TokenObtainPairView):
    """
    SimpleJWT's stock token view with one extra rule: the submitted address
    must sit on an allowed domain (caar.dz by default). The check runs before
    the account is looked up, so a foreign address gets the same rejection
    whether or not it exists -- the endpoint never becomes an oracle for
    which emails are registered.

    Emits a plain {"detail": ...} body like GoogleLoginView, because that's
    what the login page reads for its error banner.
    """

    def post(self, request, *args, **kwargs):
        data = request.data if isinstance(request.data, dict) else {}
        email = data.get(Employe.USERNAME_FIELD)
        if email:
            try:
                validate_email_domain(email)
            except DjangoValidationError as exc:
                return Response({"detail": exc.messages[0]}, status=status.HTTP_400_BAD_REQUEST)
        # No address (or a non-dict body) -- let the serializer report it as
        # the missing field it is rather than as a domain problem.
        return super().post(request, *args, **kwargs)


class GoogleLoginView(APIView):
    """
    "Sign in with Google" -- alongside, not instead of, the password login.

    The frontend hands us the Google ID token (a JWT signed by Google, not
    ours) obtained from Google Identity Services. We verify it was really
    issued by Google for *our* OAuth client, optionally restrict it to a
    configured Workspace domain, then look up the matching Employe by email.

    The email Google reports must also sit on an allowed domain (caar.dz by
    default) -- see apps/common/validators.py. That check is on the email
    rather than on the "hd" claim because "hd" is simply absent from personal
    Google accounts, which would otherwise sail past a Workspace-only check.

    We never create an Employe here: accounts are still provisioned by IT
    with a matricule/poste/affectation first (see EmployeViewSet docstring),
    same as today -- Google Sign-In only replaces typing a password for an
    account that already exists.
    """

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        token = request.data.get("credential")
        if not token:
            return Response({"detail": "Jeton Google manquant."}, status=status.HTTP_400_BAD_REQUEST)

        if not settings.GOOGLE_OAUTH_CLIENT_ID:
            return Response(
                {"detail": "La connexion Google n'est pas configurée sur ce serveur."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        try:
            idinfo = google_id_token.verify_oauth2_token(
                token, google_requests.Request(), settings.GOOGLE_OAUTH_CLIENT_ID
            )
        except ValueError:
            return Response({"detail": "Jeton Google invalide ou expiré."}, status=status.HTTP_400_BAD_REQUEST)

        if settings.GOOGLE_WORKSPACE_DOMAIN and idinfo.get("hd") != settings.GOOGLE_WORKSPACE_DOMAIN:
            return Response(
                {"detail": "Ce compte Google n'appartient pas au domaine autorisé."},
                status=status.HTTP_403_FORBIDDEN,
            )

        email = idinfo.get("email")
        if not email or not idinfo.get("email_verified"):
            return Response(
                {"detail": "L'adresse email de ce compte Google n'est pas vérifiée."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            validate_email_domain(email)
        except DjangoValidationError as exc:
            return Response({"detail": exc.messages[0]}, status=status.HTTP_403_FORBIDDEN)

        # Look the employee up by address first, then decide why they can't have a
        # token, so a suspended account gets a real explanation instead of looking
        # like the address is unknown. is_active is the flag SimpleJWT re-checks on
        # every request, and the pre_save receiver in signals.py keeps it equal to
        # "statut is A" -- but that only runs on save(), so a queryset.update() could
        # desync the two. Both are required, which fails closed either way.
        employe = Employe.objects.filter(email_entreprise__iexact=email).first()
        if employe is None:
            return Response(
                {"detail": "Aucun compte CAAR IT Desk associé à cette adresse email. Contactez la DSI."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if not employe.is_active or employe.statut != Employe.Statut.ACTIF:
            return Response(
                {"detail": "Votre compte est désactivé. Contactez la DSI."},
                status=status.HTTP_403_FORBIDDEN,
            )

        refresh = RefreshToken.for_user(employe)
        return Response({"access": str(refresh.access_token), "refresh": str(refresh)})
