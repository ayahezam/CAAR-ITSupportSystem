from rest_framework.routers import DefaultRouter

from .views import EquipementViewSet, TypeEquipementViewSet

router = DefaultRouter()
router.register("types", TypeEquipementViewSet, basename="type-equipement")
router.register("", EquipementViewSet, basename="equipement")

urlpatterns = router.urls
