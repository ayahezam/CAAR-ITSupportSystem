from django import forms
from django.contrib import admin

from apps.employees.models import Affectation

from .models import Equipement, TypeEquipement


@admin.register(TypeEquipement)
class TypeEquipementAdmin(admin.ModelAdmin):
    list_display = (
        "code_type", "nom_type", "champs_requis",
        "duree_vie_ans", "cout_remplacement_estime", "cout_reparation_estime",
    )
    fields = (
        "nom_type", "champs_requis",
        "duree_vie_ans", "cout_remplacement_estime", "cout_reparation_estime",
    )


class EquipementAdminForm(forms.ModelForm):
    # Purely a UI filter -- not a model field, never saved anywhere. Picking an
    # agency here just narrows the "bureau" choices below (bureau is a
    # ChainedForeignKey watching a sibling field named "affectation" -- this
    # field IS that sibling, it just isn't persisted on Equipement itself).
    affectation = forms.ModelChoiceField(
        queryset=Affectation.objects.all(),
        required=False,
        label="Filtrer par agence/departement",
        help_text="Choisissez une agence pour filtrer la liste des bureaux ci-dessous.",
    )

    class Meta:
        model = Equipement
        fields = "__all__"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if self.instance and self.instance.pk and self.instance.bureau_id:
            self.fields["affectation"].initial = self.instance.bureau.affectation_id

    def clean(self):
        cleaned_data = super().clean()
        cleaned_data.pop("affectation", None)
        return cleaned_data


@admin.register(Equipement)
class EquipementAdmin(admin.ModelAdmin):
    form = EquipementAdminForm
    list_display = ("num_inventaire", "designation", "type_equipement", "statut", "quantite", "location_label")
    list_filter = ("statut", "type_equipement", "bureau__affectation")
    search_fields = ("num_inventaire", "designation")
    fields = (
        "num_inventaire", "designation", "type_equipement", "caracteristiques",
        "affectation", "bureau",
        "date_acquisition", "statut", "quantite",
    )