from django.contrib import admin
from django.urls import include, path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.employees.views import GoogleLoginView

urlpatterns = [
    path("admin/", admin.site.urls),

    path("api/auth/login/", TokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("api/auth/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("api/auth/google/", GoogleLoginView.as_view(), name="google_login"),

    path("api/employees/", include("apps.employees.urls")),
    path("api/inventory/", include("apps.inventory.urls")),
    path("api/tickets/", include("apps.tickets.urls")),
    path("api-auth/", include("rest_framework.urls")),

    path("chaining/", include("smart_selects.urls")),
]
