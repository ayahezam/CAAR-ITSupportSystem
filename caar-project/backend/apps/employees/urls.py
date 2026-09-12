from rest_framework.routers import DefaultRouter

from .views import AffectationViewSet, BureauViewSet, EmployeViewSet, PosteViewSet

router = DefaultRouter()
router.register("postes", PosteViewSet, basename="poste")
router.register("affectations", AffectationViewSet, basename="affectation")
router.register("bureaux", BureauViewSet, basename="bureau")
router.register("", EmployeViewSet, basename="employe")

urlpatterns = router.urls
