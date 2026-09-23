from rest_framework.routers import DefaultRouter

from .views import (
    AffectationViewSet,
    BureauViewSet,
    EmployeViewSet,
    HistoriqueViewSet,
    PosteViewSet,
)

router = DefaultRouter()
router.register("postes", PosteViewSet, basename="poste")
router.register("affectations", AffectationViewSet, basename="affectation")
router.register("bureaux", BureauViewSet, basename="bureau")
router.register("history", HistoriqueViewSet, basename="employe-history")
router.register("", EmployeViewSet, basename="employe")

urlpatterns = router.urls
