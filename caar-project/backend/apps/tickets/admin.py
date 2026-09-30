from django.contrib import admin

from .models import Intervention


@admin.register(Intervention)
class InterventionAdmin(admin.ModelAdmin):
    list_display = (
        "id", "demandeur", "equipement", "statut_ticket", "intervenant",
        "date_demande", "date_cloture",
    )
    list_filter = ("statut_ticket",)
    search_fields = ("description", "demandeur__matricule", "demandeur__nom")
    readonly_fields = (
        "date_demande", "date_validation_chef", "date_assignation",
        "date_resolution", "date_cloture",
    )