from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone


class Intervention(models.Model):
    class Statut(models.TextChoices):
        NOUVEAU = "nouveau", "Nouveau"                    # submitted, waiting on the demandeur's chef
        APPROUVE_CHEF = "approuve_chef", "Approuve par le chef"  # chef approved, waiting on IT manager
        REJETE_CHEF = "rejete_chef", "Rejete par le chef"        # terminal -- chef declined it
        ASSIGNE = "assigne", "Assigné"
        EN_COURS = "en_cours", "En Cours"
        A_VERIFIER = "a_verifier", "À Vérifier"
        CLOTURE = "cloture", "Clôturé"
        ANNULE = "annule", "Annulé par le demandeur"       # terminal -- demandeur pulled it after chef approval

    demandeur = models.ForeignKey(
        "employees.Employe", on_delete=models.PROTECT,
        related_name="tickets_soumis", db_column="matricule_demandeur",
    )
    equipement = models.ForeignKey(
        "inventory.Equipement", on_delete=models.SET_NULL,
        null=True, blank=True, db_column="num_inventaire",
    )
    description = models.TextField()
    statut_ticket = models.CharField(max_length=20, choices=Statut.choices, default=Statut.NOUVEAU)
    intervenant = models.ForeignKey(
        "employees.Employe", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="tickets_traites", db_column="matricule_intervenant",
    )

    date_demande = models.DateTimeField(auto_now_add=True)
    date_validation_chef = models.DateTimeField(null=True, blank=True)
    commentaire_chef = models.TextField(null=True, blank=True)
    date_assignation = models.DateTimeField(null=True, blank=True)
    date_resolution = models.DateTimeField(null=True, blank=True)
    date_cloture = models.DateTimeField(null=True, blank=True)
    rapport_final = models.TextField(null=True, blank=True)

    # AI-assisted triage, gathered at submission time (see apps.tickets.llm).
    # Both are best-effort and optional: if the LLM isn't configured or the
    # call fails, tickets are created with these left null -- never blocked.
    details_supplementaires = models.JSONField(
        null=True, blank=True,
        help_text="Reponses de l'employe aux questions de clarification posees par l'IA a la soumission.",
    )
    analyse_ia = models.TextField(
        null=True, blank=True,
        help_text=(
            "Recommandation reparer/remplacer redigee par l'IA pour le manager IT, "
            "combinant l'algorithme deterministe (Equipement.repair_or_replace_recommendation) "
            "et les details qualitatifs fournis par l'employe."
        ),
    )

    # Self-service cancellation by the demandeur, once past NOUVEAU (a
    # not-yet-approved ticket is hard-deleted instead -- see
    # InterventionViewSet.destroy -- since there's nothing yet to justify).
    date_annulation = models.DateTimeField(null=True, blank=True)
    justification_annulation = models.TextField(null=True, blank=True)

    class Meta:
        db_table = "intervention"
        ordering = ["-date_demande"]

    def __str__(self):
        return f"Ticket #{self.pk} - {self.get_statut_ticket_display()}"

    def clean(self):
        if self.equipement_id and self.demandeur_id:
            equipement_affectation_id = self.equipement.affectation_id
            demandeur_affectation_id = self.demandeur.affectation_id
            if equipement_affectation_id and demandeur_affectation_id and equipement_affectation_id != demandeur_affectation_id:
                raise ValidationError(
                    {"equipement": "Cet equipement n'appartient pas a l'agence/departement du demandeur."}
                )

    # --- workflow transitions: the only way statut_ticket should change ---

    def valider_par_chef(self):
        if self.statut_ticket != self.Statut.NOUVEAU:
            raise ValidationError("Only a new ticket can be approved by a chef.")
        self.statut_ticket = self.Statut.APPROUVE_CHEF
        self.date_validation_chef = timezone.now()
        self.save()

    def rejeter_par_chef(self, commentaire=""):
        if self.statut_ticket != self.Statut.NOUVEAU:
            raise ValidationError("Only a new ticket can be rejected by a chef.")
        self.statut_ticket = self.Statut.REJETE_CHEF
        self.date_validation_chef = timezone.now()
        self.commentaire_chef = commentaire
        self.save()

    def assigner(self, intervenant):
        if self.statut_ticket != self.Statut.APPROUVE_CHEF:
            raise ValidationError("Only a chef-approved ticket can be assigned.")
        self.intervenant = intervenant
        self.statut_ticket = self.Statut.ASSIGNE
        self.date_assignation = timezone.now()
        self.save()

    def demarrer(self):
        if self.statut_ticket != self.Statut.ASSIGNE:
            raise ValidationError("Only an assigned ticket can be started.")
        self.statut_ticket = self.Statut.EN_COURS
        self.save()

    def resoudre(self, rapport=""):
        if self.statut_ticket != self.Statut.EN_COURS:
            raise ValidationError("Only a ticket in progress can be marked resolved.")
        self.statut_ticket = self.Statut.A_VERIFIER
        self.date_resolution = timezone.now()
        self.rapport_final = rapport
        self.save()

    def cloturer(self):
        if self.statut_ticket != self.Statut.A_VERIFIER:
            raise ValidationError("Only a resolved (to-verify) ticket can be closed.")
        self.statut_ticket = self.Statut.CLOTURE
        self.date_cloture = timezone.now()
        self.save()

    def annuler(self, justification):
        if self.statut_ticket in (self.Statut.CLOTURE, self.Statut.REJETE_CHEF, self.Statut.ANNULE):
            raise ValidationError("Ce ticket est deja termine et ne peut plus etre annule.")
        if self.statut_ticket == self.Statut.NOUVEAU:
            raise ValidationError("Une demande pas encore traitee par le chef se supprime, elle ne s'annule pas.")
        if not justification or not justification.strip():
            raise ValidationError("Une justification est requise pour annuler une demande deja approuvee.")
        self.statut_ticket = self.Statut.ANNULE
        self.date_annulation = timezone.now()
        self.justification_annulation = justification
        self.save()