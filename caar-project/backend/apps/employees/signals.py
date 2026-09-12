from django.db.models.signals import pre_save
from django.dispatch import receiver
from django.utils import timezone

from .models import Employe, HistoriqueAffectation, HistoriqueBureau, HistoriquePoste


@receiver(pre_save, sender=Employe)
def track_employe_changes(sender, instance, **kwargs):
    """
    Every time an employee's poste/affectation/bureau changes, write a row
    to the matching historique_* table recording what it WAS before the
    change. This runs automatically so nobody has to remember to log it.
    """
    if not instance.pk:
        return  # brand new employee, nothing to compare against yet

    try:
        old = Employe.objects.get(pk=instance.pk)
    except Employe.DoesNotExist:
        return

    today = timezone.now().date()

    if old.affectation_id != instance.affectation_id and old.affectation_id is not None:
        HistoriqueAffectation.objects.create(
            employe=instance, affectation_id=old.affectation_id, date_affectation=today
        )
    if old.poste_id != instance.poste_id and old.poste_id is not None:
        HistoriquePoste.objects.create(employe=instance, poste_id=old.poste_id, date_poste=today)
    if old.bureau_id != instance.bureau_id and old.bureau_id is not None:
        HistoriqueBureau.objects.create(employe=instance, bureau_id=old.bureau_id, date_bureau=today)
