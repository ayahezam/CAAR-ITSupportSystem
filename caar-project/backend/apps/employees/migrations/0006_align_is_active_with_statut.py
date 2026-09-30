from django.db import migrations


def align_is_active_with_statut(apps, schema_editor):
    """
    Employe.is_active is now derived from Employe.statut on every save (see the
    pre_save receiver in apps/employees/signals.py). Rows written before that
    receiver existed were never aligned, so bring them in line here: a row is
    active if and only if its statut is "A".

    Written as an UPDATE rather than save() so the pre_save receiver isn't in
    play and the historique_* audit rows aren't touched -- this is a repair of
    a derived column, not a business change.
    """
    Employe = apps.get_model("employees", "Employe")
    db_alias = schema_editor.connection.alias
    Employe.objects.using(db_alias).filter(statut="A", is_active=False).update(is_active=True)
    Employe.objects.using(db_alias).exclude(statut="A").update(is_active=False)


class Migration(migrations.Migration):

    dependencies = [
        ("employees", "0005_alter_employe_email_entreprise"),
    ]

    operations = [
        migrations.RunPython(align_is_active_with_statut, migrations.RunPython.noop),
    ]
