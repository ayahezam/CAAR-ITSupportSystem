from datetime import date
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import models
from smart_selects.db_fields import ChainedForeignKey


class TypeEquipement(models.Model):
    code_type = models.AutoField(primary_key=True)
    nom_type = models.CharField(max_length=100, unique=True)
    champs_requis = models.JSONField()

    # Repair-vs-replace inputs (see Equipement.repair_or_replace_recommendation).
    # Estimates by category rather than per-unit purchase price, since that's
    # what IT actually knows offhand -- roughly what a new one costs today,
    # roughly what a typical repair costs, and how many years it's expected
    # to stay useful before it's considered obsolete outright.
    duree_vie_ans = models.PositiveSmallIntegerField(
        default=5, help_text="Durée de vie utile estimée (années) avant obsolescence."
    )
    cout_remplacement_estime = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("0"),
        help_text="Coût estimé d'un remplacement à neuf (DZD).",
    )
    cout_reparation_estime = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("0"),
        help_text="Coût moyen estimé d'une réparation pour ce type d'équipement (DZD).",
    )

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

    def repair_or_replace_recommendation(self):
        """
        Repair-vs-replace heuristic for the "should we fix this or buy a new
        one" call IT makes on every ticket. Combines two signals:

        1. Age vs. the equipment type's expected useful lifespan (linear
           depreciation to 0 value at end of life) -- past that point the
           item is obsolete and gets replaced no matter how cheap a repair
           would be, per Mourad's request.
        2. Estimated repair cost vs. the item's *current* depreciated value
           -- a repair that costs more than the item is currently worth
           isn't worth doing even if the item still has nominal life left.

        As the item nears the end of its expected life (80%+) we lean
        toward replacement even when a repair would still be technically
        cheaper, since a repair now just delays a replacement that's coming
        soon anyway.

        Always returns a dict (never None) -- if the equipment type hasn't
        had its cost fields configured yet, the recommendation degrades
        gracefully to an age-only call and says so explicitly.
        """
        type_eq = self.type_equipement
        lifespan = type_eq.duree_vie_ans or 1
        replacement_cost = type_eq.cout_remplacement_estime or Decimal("0")
        repair_cost = type_eq.cout_reparation_estime or Decimal("0")
        has_cost_data = replacement_cost > 0 and repair_cost > 0

        age_years = round((date.today() - self.date_acquisition).days / 365.25, 1)
        age_ratio = age_years / lifespan
        depreciation_ratio = min(age_ratio, 1.0)
        current_value = (replacement_cost * (Decimal("1") - Decimal(str(depreciation_ratio)))).quantize(Decimal("0.01"))

        if age_ratio >= 1.0:
            action = "remplacer"
            reason = (
                f"Équipement au-delà de sa durée de vie utile estimée "
                f"({age_years} ans pour {lifespan} ans attendus) : considéré obsolète."
            )
        elif not has_cost_data:
            near_end_of_life = age_ratio >= 0.8
            action = "remplacer" if near_end_of_life else "reparer"
            reason = (
                f"{'Équipement proche de sa fin de vie utile' if near_end_of_life else 'Équipement encore dans sa durée de vie utile'} "
                f"({age_years}/{lifespan} ans). Coûts non configurés pour ce type d'équipement : "
                "recommandation basée sur l'âge uniquement."
            )
        elif repair_cost >= current_value:
            action = "remplacer"
            reason = (
                f"Le coût de réparation estimé ({repair_cost} DZD) dépasse la valeur actuelle "
                f"de l'équipement après dépréciation ({current_value} DZD)."
            )
        elif age_ratio >= 0.8:
            action = "remplacer"
            reason = (
                f"Équipement proche de sa fin de vie utile ({age_years}/{lifespan} ans) : "
                "un remplacement est plus rentable à long terme, même si une réparation reste possible."
            )
        else:
            action = "reparer"
            reason = (
                f"Réparation ({repair_cost} DZD) nettement plus économique que le remplacement "
                f"({replacement_cost} DZD), et l'équipement est encore dans sa durée de vie utile "
                f"({age_years}/{lifespan} ans)."
            )

        return {
            "action": action,
            "reason": reason,
            "age_annees": age_years,
            "duree_vie_ans": lifespan,
            "valeur_actuelle_estimee": float(current_value) if has_cost_data else None,
            "cout_remplacement_estime": float(replacement_cost) if has_cost_data else None,
            "cout_reparation_estime": float(repair_cost) if has_cost_data else None,
        }