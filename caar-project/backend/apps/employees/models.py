from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from smart_selects.db_fields import ChainedForeignKey

from apps.common.validators import validate_email_domain


class Poste(models.Model):
    code_poste = models.AutoField(primary_key=True)
    lib_poste = models.CharField(max_length=100)  # e.g. Administrateur, Conseiller, Stagiaire

    class Meta:
        db_table = "poste"

    def __str__(self):
        return self.lib_poste

class Affectation(models.Model):
    class Type(models.TextChoices):
        AGENCE_DIRECTE = "agence directe", "Agence directe"
        DEPARTEMENT = "departement", "Departement"
        AGENCE_INDIRECTE = "agence indirecte", "Agence indirecte"

    code_affectation = models.AutoField(primary_key=True)
    lib_affectation = models.CharField(max_length=150)
    type_affectation = models.CharField(max_length=30, choices=Type.choices)
    chef = models.ForeignKey(
        "Employe", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="affectations_dirigees", db_column="matricule_chef",
    )

    class Meta:
        db_table = "affectation"

    def __str__(self):
        return self.lib_affectation

    def clean(self):
        from django.core.exceptions import ValidationError

        if self.chef_id and self.chef.affectation_id != self.pk:
            raise ValidationError({"chef": "Le chef doit lui-meme etre affecte a cette affectation."})



class Bureau(models.Model):
    code_bureau = models.AutoField(primary_key=True)
    nom_bureau = models.CharField(max_length=100)  # e.g. Bureau 12, Open Space, Salle Serveur
    affectation = models.ForeignKey(Affectation, on_delete=models.CASCADE, db_column="code_affectation")

    class Meta:
        db_table = "bureau"

    def __str__(self):
        return self.nom_bureau


class EmployeManager(BaseUserManager):
    def create_user(self, matricule, email_entreprise, nom, prenom, password=None, **extra):
        if not email_entreprise:
            raise ValueError("Email is required")
        email_entreprise = self.normalize_email(email_entreprise)
        # create_user() never runs full_clean(), so the field validator on
        # email_entreprise doesn't fire here -- this is what keeps
        # create_accounts.py / seed_data.py / createsuperuser on the same
        # allowed domain as the admin forms.
        validate_email_domain(email_entreprise)
        user = self.model(
            matricule=matricule,
            email_entreprise=email_entreprise,
            nom=nom,
            prenom=prenom,
            **extra,
        )
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, matricule, email_entreprise, nom, prenom, password=None, **extra):
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        return self.create_user(matricule, email_entreprise, nom, prenom, password, **extra)


class Employe(AbstractBaseUser, PermissionsMixin):
    class Statut(models.TextChoices):
        ACTIF = "A", "Actif"
        INACTIF = "I", "Inactif"

    matricule = models.CharField(max_length=7, primary_key=True)
    # The allowed-domain check rides on the field itself so every path that
    # validates an Employe (Django Admin, ModelForms, DRF serializers) picks
    # it up for free; see apps/common/validators.py.
    email_entreprise = models.EmailField(unique=True, validators=[validate_email_domain])
    nom = models.CharField(max_length=100)
    prenom = models.CharField(max_length=100)
    statut = models.CharField(max_length=1, choices=Statut.choices, default=Statut.ACTIF)

    poste = models.ForeignKey(Poste, on_delete=models.SET_NULL, null=True, db_column="code_poste")
    affectation = models.ForeignKey(Affectation, on_delete=models.SET_NULL, null=True, db_column="code_affectation")
    bureau = ChainedForeignKey(
        Bureau,
        chained_field="affectation",
        chained_model_field="affectation",
        show_all=False,
        auto_choose=False,
        sort=True,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        unique=True,
        db_column="code_bureau",
    )

    is_staff = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    objects = EmployeManager()

    USERNAME_FIELD = "email_entreprise"
    REQUIRED_FIELDS = ["matricule", "nom", "prenom"]

    class Meta:
        db_table = "employe"

    def __str__(self):
        return f"{self.prenom} {self.nom} ({self.matricule})"

    def clean(self):
        from django.core.exceptions import ValidationError

        if self.bureau_id and self.affectation_id and self.bureau.affectation_id != self.affectation_id:
            raise ValidationError(
                {"bureau": "Ce bureau appartient a une autre affectation que celle de l'employe."}
            )


class HistoriqueAffectation(models.Model):
    employe = models.ForeignKey(Employe, on_delete=models.CASCADE, db_column="matricule")
    affectation = models.ForeignKey(Affectation, on_delete=models.CASCADE, db_column="code_affectation")
    date_affectation = models.DateField()

    class Meta:
        db_table = "historique_affectation"


class HistoriquePoste(models.Model):
    employe = models.ForeignKey(Employe, on_delete=models.CASCADE, db_column="matricule")
    poste = models.ForeignKey(Poste, on_delete=models.CASCADE, db_column="code_poste")
    date_poste = models.DateField()

    class Meta:
        db_table = "historique_poste"


class HistoriqueBureau(models.Model):
    employe = models.ForeignKey(Employe, on_delete=models.CASCADE, db_column="matricule")
    bureau = models.ForeignKey(Bureau, on_delete=models.CASCADE, db_column="code_bureau")
    date_bureau = models.DateField()

    class Meta:
        db_table = "historique_bureau"
