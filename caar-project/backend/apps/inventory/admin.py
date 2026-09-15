from django.contrib import admin

from .models import Equipement, TypeEquipement


@admin.register(TypeEquipement)
class TypeEquipementAdmin(admin.ModelAdmin):
    list_display = ("code_type", "nom_type", "champs_requis")


@admin.register(Equipement)
class EquipementAdmin(admin.ModelAdmin):
    list_display = ("num_inventaire", "designation", "type_equipement", "statut", "quantite", "location_label")
    list_filter = ("statut", "type_equipement", "bureau__affectation")
    search_fields = ("num_inventaire", "designation")