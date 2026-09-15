from django.core.exceptions import ValidationError
from django.db import models


class TypeEquipement(models.Model):
    code_type = models.AutoField(primary_key=True)
    nom_type = models.CharField(max_length=100, unique=True)  # PC, Imprimante, Switch Reseau
    champs_requis = models.JSONField()  # e.g. ["ram", "cpu", "disque"]

    class Meta:
        db_table = "type_equipement"

    def __str__(self):
        return self.nom_type


class Equipement(models.Model):
    num_inventaire = models.CharField(max_length=50, primary_key=True)
    designation = models.CharField(max_length=200)
    type_equipement = models.ForeignKey(TypeEquipement, on_delete=models.PROTECT, db_column="code_type")
    caracteristiques = models.JSONField(null=True, blank=True)

    # Equipment is always owned by a specific room now -- no more "bulk, department-level"
    # equipment without a bureau. An equipment's affectation is reachable via bureau.affectation
    # (see the affectation_id property below) -- there is no separate stored column for it.
    bureau = models.ForeignKey("employees.Bureau", on_delete=models.PROTECT, db_column="code_bureau")

    date_acquisition = models.DateField()
    statut = models.CharField(max_length=50)  # Fonctionnel, En Panne
    quantite = models.PositiveIntegerField()

    class Meta:
        db_table = "equipement"
        constraints = [
            models.CheckConstraint(check=models.Q(quantite__gte=0), name="quantite_non_negative"),
        ]

    def __str__(self):
        return self.designation

    def clean(self):
        required = set(self.type_equipement.champs_requis or [])
        provided = set((self.caracteristiques or {}).keys())
        missing = required - provided
        if missing:
            raise ValidationError(f"Missing required fields for this equipment type: {missing}")

    @property
    def location_label(self):
        return str(self.bureau)

    @property
    def affectation_id(self):
        """The department this equipment belongs to, derived from its bureau.

        IMPORTANT: this is a Python property, not a real database column. You can
        use equipement.affectation_id on a loaded instance, but you CANNOT filter a
        queryset with it (Equipement.objects.filter(affectation_id=...) will error) --
        use bureau__affectation_id instead for queryset filtering.
        """
        return self.bureau.affectation_id