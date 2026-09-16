from django.core.exceptions import ValidationError
from django.db import models
from smart_selects.db_fields import ChainedForeignKey


class TypeEquipement(models.Model):
    code_type = models.AutoField(primary_key=True)
    nom_type = models.CharField(max_length=100, unique=True)
    champs_requis = models.JSONField()

    class Meta:
        db_table = "type_equipement"

    def __str__(self):
        return self.nom_type


class Equipement(models.Model):
    num_inventaire = models.CharField(max_length=50, primary_key=True)
    designation = models.CharField(max_length=200)
    type_equipement = models.ForeignKey(TypeEquipement, on_delete=models.PROTECT, db_column="code_type")
    caracteristiques = models.JSONField(null=True, blank=True)

    bureau = ChainedForeignKey(
        "employees.Bureau",
        chained_field="affectation",
        chained_model_field="affectation",
        show_all=False,
        auto_choose=False,
        sort=True,
        on_delete=models.PROTECT,
        db_column="code_bureau",
    )

    date_acquisition = models.DateField()
    statut = models.CharField(max_length=50)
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
        """The department this equipment belongs to, derived from its bureau."""
        return self.bureau.affectation_id