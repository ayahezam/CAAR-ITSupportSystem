from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import Affectation, Bureau, Employe, HistoriqueAffectation, HistoriqueBureau, HistoriquePoste, Poste


@admin.register(Employe)
class EmployeAdmin(UserAdmin):
    model = Employe
    list_display = ("matricule", "nom", "prenom", "email_entreprise", "poste", "affectation", "is_staff")
    list_filter = ("statut", "is_staff", "affectation")
    search_fields = ("matricule", "nom", "prenom", "email_entreprise")
    ordering = ("nom",)
    # is_active is a mirror of `statut`, kept in step by the pre_save receiver in
    # signals.py. Read-only here so /admin/ offers one control for "can this person
    # use the system" instead of two that silently disagree.
    readonly_fields = ("is_active",)

    fieldsets = (
        (None, {"fields": ("matricule", "email_entreprise", "password")}),
        ("Infos personnelles", {"fields": ("nom", "prenom", "statut", "is_active")}),
        ("Affectation", {"fields": ("poste", "affectation", "bureau")}),
        ("Permissions", {"fields": ("is_staff", "is_superuser", "groups", "user_permissions")}),
    )
    add_fieldsets = (
        (None, {
            "classes": ("wide",),
            "fields": ("matricule", "email_entreprise", "nom", "prenom", "password1", "password2"),
        }),
    )


@admin.register(Affectation)
class AffectationAdmin(admin.ModelAdmin):
    list_display = ("code_affectation", "lib_affectation", "type_affectation", "chef")
    list_filter = ("type_affectation",)


@admin.register(Bureau)
class BureauAdmin(admin.ModelAdmin):
    list_display = ("code_bureau", "nom_bureau", "affectation")
    list_filter = ("affectation",)


@admin.register(Poste)
class PosteAdmin(admin.ModelAdmin):
    list_display = ("code_poste", "lib_poste")


@admin.register(HistoriqueAffectation)
class HistoriqueAffectationAdmin(admin.ModelAdmin):
    list_display = ("employe", "affectation", "date_affectation")
    readonly_fields = [f.name for f in HistoriqueAffectation._meta.fields]


@admin.register(HistoriquePoste)
class HistoriquePosteAdmin(admin.ModelAdmin):
    list_display = ("employe", "poste", "date_poste")
    readonly_fields = [f.name for f in HistoriquePoste._meta.fields]


@admin.register(HistoriqueBureau)
class HistoriqueBureauAdmin(admin.ModelAdmin):
    list_display = ("employe", "bureau", "date_bureau")
    readonly_fields = [f.name for f in HistoriqueBureau._meta.fields]
