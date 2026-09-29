import csv
import re
from pathlib import Path

from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.common.validators import validate_email_domain
from apps.employees.models import Affectation, Bureau, Employe, Poste

# Column order used when the CSV has no header row, and the set of columns
# recognised when it does. "email" is the only required one.
EMAIL_COLUMN = "email"
OPTIONAL_COLUMNS = [
    "matricule",
    "nom",
    "prenom",
    "poste",
    "affectation",
    "bureau",
    "is_staff",
    "is_superuser",
    "statut",
]
KNOWN_COLUMNS = {EMAIL_COLUMN, *OPTIONAL_COLUMNS}

# Employe.matricule is a CharField(max_length=7), so there are 10^7 possible
# keys; six digits is comfortably inside that and sorts the same way as the
# hand-made ones already in the database ("0001".."0006", "1001").
MATRICULE_WIDTH = 6

TRUTHY = {"1", "true", "yes", "y", "oui", "o", "vrai", "t"}


class Command(BaseCommand):
    help = (
        "Create employee accounts from a list of emails, so employees can sign in "
        "with Google without ever registering themselves. Rejects any address off "
        "an allowed domain. New accounts get an unusable password, which blocks "
        "the password login and leaves Google as the only way in."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "emails",
            nargs="*",
            metavar="EMAIL",
            help="One or more email addresses, space separated.",
        )
        parser.add_argument(
            "--csv",
            dest="csv_path",
            type=Path,
            help=(
                "Read the list from a CSV file instead. With a header row, the "
                f"columns are: {', '.join([EMAIL_COLUMN, *OPTIONAL_COLUMNS])} (only "
                "'email' required). Without a header row, the first column is taken "
                "as the email."
            ),
        )
        parser.add_argument(
            "--affectation",
            help="Default affectation name (lib_affectation) for rows that don't set one.",
        )
        parser.add_argument(
            "--poste",
            help="Default poste name (lib_poste) for rows that don't set one.",
        )
        parser.add_argument(
            "--bureau",
            help="Default bureau name (nom_bureau) for rows that don't set one. Created if missing.",
        )
        parser.add_argument(
            "--update",
            action="store_true",
            help="Also apply changes to employees who already exist (default: leave them alone).",
        )
        parser.add_argument(
            "--with-password",
            action="store_true",
            help=(
                "Keep password login available by setting a random password instead "
                "of an unusable one. The password is never printed and cannot be "
                "recovered -- use 'manage.py changepassword' to set a real one."
            ),
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Report what would happen without writing anything.",
        )

    # -- input ---------------------------------------------------------------

    def handle(self, *args, **options):
        rows = self._read_rows(options)
        if not rows:
            raise CommandError(
                "No emails given. Pass them as arguments, or use --csv. See "
                "--help for the expected format."
            )

        dry_run = options["dry_run"]
        if dry_run:
            self.stdout.write(self.style.WARNING("DRY RUN -- nothing will be written."))

        created, updated, skipped, errors = [], [], [], []
        taken = set(Employe.objects.values_list("matricule", flat=True))
        next_matricule = self._first_free_matricule(taken)

        for index, row in enumerate(rows, start=1):
            try:
                email = self._clean_email(row.get(EMAIL_COLUMN, ""))
            except ValidationError as exc:
                errors.append(f"line {index}: {'; '.join(exc.messages)}")
                continue

            existing = Employe.objects.filter(email_entreprise__iexact=email).first()
            if existing and not options["update"]:
                skipped.append(existing)
                continue

            try:
                with transaction.atomic():
                    employee = self._save(
                        row=row,
                        email=email,
                        existing=existing,
                        options=options,
                        taken=taken,
                        next_matricule=next_matricule,
                        dry_run=dry_run,
                    )
            except ValidationError as exc:
                errors.append(f"{email}: {'; '.join(exc.messages)}")
                continue

            if existing:
                updated.append(employee)
            else:
                created.append(employee)
                taken.add(employee.matricule)
                next_matricule += 1

        self._report(created, updated, skipped, errors, dry_run)

    def _read_rows(self, options):
        if options["csv_path"]:
            return self._read_csv(options["csv_path"])
        return [{EMAIL_COLUMN: value} for value in options["emails"] if value.strip()]

    def _read_csv(self, path):
        if not path.is_file():
            raise CommandError(f"CSV file not found: {path}")

        with path.open(newline="", encoding="utf-8-sig") as handle:
            sample = handle.read(2048)
            handle.seek(0)
            if not sample.strip():
                return []
            has_header = EMAIL_COLUMN in {cell.strip().lower() for cell in sample.splitlines()[0].split(",")}

            if has_header:
                reader = csv.DictReader(handle)
                return [
                    {(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
                    for row in reader
                    if any((v or "").strip() for v in row.values())
                ]

            # No header: first column is the email, everything else ignored.
            return [
                {EMAIL_COLUMN: row[0].strip()}
                for row in csv.reader(handle)
                if row and row[0].strip()
            ]

    # -- per-row work --------------------------------------------------------

    def _clean_email(self, raw):
        email = (raw or "").strip()
        if not email:
            raise ValidationError("email is empty")
        if "@" not in email:
            raise ValidationError(f"{email!r} is not a valid email address")
        # Same normalisation the user manager applies, so a lookup by
        # email_entreprise__iexact in GoogleLoginView lines up.
        email = Employe.objects.normalize_email(email)
        validate_email_domain(email)
        return email

    def _save(self, *, row, email, existing, options, taken, next_matricule, dry_run):
        defaults = {
            "nom": row.get("nom") or (existing.nom if existing else ""),
            "prenom": row.get("prenom") or (existing.prenom if existing else ""),
            "poste": self._lookup(Poste, "lib_poste", row.get("poste") or options["poste"]),
            "affectation": self._lookup(
                Affectation, "lib_affectation", row.get("affectation") or options["affectation"]
            ),
            "is_staff": self._flag(row.get("is_staff"), existing.is_staff if existing else False),
            "is_superuser": self._flag(
                row.get("is_superuser"), existing.is_superuser if existing else False
            ),
            "statut": row.get("statut") or (existing.statut if existing else Employe.Statut.ACTIF),
        }
        if not existing:
            guessed_nom, guessed_prenom = self._name_from_email(email)
            defaults["nom"] = defaults["nom"] or guessed_nom
            defaults["prenom"] = defaults["prenom"] or guessed_prenom
            if not (defaults["nom"] and defaults["prenom"]):
                raise ValidationError(
                    "nom and prenom are both required, and this address doesn't "
                    f"contain enough to guess them from. Give them explicitly, e.g. "
                    f"'--csv' with a nom/prenom column, or re-run with "
                    f"'{email}' listed in a CSV row of 'email,nom,prenom'."
                )

        bureau_name = row.get("bureau") or options["bureau"]
        bureau = None
        if bureau_name:
            bureau = self._bureau(bureau_name, defaults["affectation"], dry_run)
        elif existing:
            bureau = existing.bureau
        defaults["bureau"] = bureau

        if not existing:
            matricule = (row.get("matricule") or "").strip() or str(next_matricule).zfill(
                MATRICULE_WIDTH
            )
            if matricule in taken:
                raise ValidationError(
                    f"matricule {matricule!r} is already taken, set one explicitly in the CSV"
                )
            employee = Employe(matricule=matricule, email_entreprise=email, **defaults)
        else:
            # On an update, only touch what was actually asked for -- a column
            # that's absent from the CSV and has no matching CLI option means
            # "leave this employee's current value alone", not "blank it".
            # nom/prenom/statut always carry over, they default to the current
            # value anyway.
            employee = existing
            explicit = {name for name, value in defaults.items() if (row.get(name) or "").strip()}
            explicit |= {n for n in ("poste", "affectation", "bureau") if options.get(n)}
            for field, value in defaults.items():
                if field in explicit or field in {"nom", "prenom", "statut"}:
                    setattr(employee, field, value)
            employee.email_entreprise = email

        # Run the real model validation (allowed email domain, bureau/affectation
        # coherence via Employe.clean(), required fields) before anything reaches
        # the database.
        #
        # poste/affectation are excluded on purpose: they're declared null=True
        # but without blank=True, so full_clean() treats them as mandatory even
        # though the column accepts NULL. Django Admin's add form dodges this by
        # not listing them at all; a command has to be explicit. Whether the
        # values themselves are real rows is already covered by _lookup/_bureau,
        # which give a far better error message than a field-level one.
        employee.full_clean(exclude=["password", "poste", "affectation"])
        if dry_run:
            return employee

        employee.save()
        if not existing and not options["with_password"]:
            # An unusable password makes check_password() always return False, so
            # the password login can never succeed for this account.
            employee.set_unusable_password()
            employee.save(update_fields=["password"])

        return employee

    def _name_from_email(self, email):
        """
        nom/prenom are required model fields, so a bare list of emails has
        nothing to put there. Take a best guess from the local part --
        "amine.benali" becomes nom "Benali", prenom "Amine" -- rather than
        forcing a CSV on the simplest invocation. Returns an empty prenom for
        a single-word local part, which the caller turns into an error instead
        of inventing a first name. The admin is expected to correct any guess
        in /admin/.
        """
        local = email.rpartition("@")[0]
        parts = [p for p in re.split(r"[._-]+", local) if p]
        if len(parts) < 2:
            return (parts[0].title() if parts else ""), ""
        return parts[-1].title(), " ".join(p.title() for p in parts[:-1])

    def _lookup(self, model, field, name):
        if not name:
            return None
        obj = model.objects.filter(**{field: name}).first()
        if obj is None:
            raise ValidationError(f"{model.__name__} {name!r} does not exist")
        return obj

    def _bureau(self, name, affectation, dry_run=False):
        bureau = Bureau.objects.filter(nom_bureau=name).first()
        if bureau is None:
            if affectation is None:
                raise ValidationError(
                    f"bureau {name!r} does not exist yet and no affectation was given to put it in"
                )
            if dry_run:
                # Don't invent rows during a dry run; validate the shape only.
                return Bureau(nom_bureau=name, affectation=affectation)
            bureau = Bureau.objects.create(nom_bureau=name, affectation=affectation)
        elif affectation is not None and bureau.affectation_id != affectation.pk:
            raise ValidationError(
                f"bureau {name!r} belongs to {bureau.affectation.lib_affectation!r}, "
                f"not {affectation.lib_affectation!r}"
            )
        return bureau

    def _flag(self, value, fallback):
        if value is None or value == "":
            return fallback
        return value.strip().lower() in TRUTHY

    def _first_free_matricule(self, taken):
        numeric = Employe.objects.filter(matricule__regex=r"^\d+$").values_list("matricule", flat=True)
        candidate = max((int(m) for m in numeric), default=0) + 1
        while str(candidate).zfill(MATRICULE_WIDTH) in taken:
            candidate += 1
        return candidate

    # -- output --------------------------------------------------------------

    def _report(self, created, updated, skipped, errors, dry_run):
        verb = "would create" if dry_run else "created"
        out = self.stdout

        for label, group, marker, style in (
            (verb, created, "+", self.style.SUCCESS),
            ("updated", updated, "~", self.style.SUCCESS),
            (
                "skipped (already exist, pass --update to change them)",
                skipped,
                "=",
                self.style.WARNING,
            ),
        ):
            if not group:
                continue
            out.write(style(f"{len(group)} {label}:"))
            for employee in group:
                out.write(f"  {marker} {employee.matricule}  {employee.email_entreprise}")

        if errors:
            out.write(self.style.ERROR(f"{len(errors)} rejected:"))
            for message in errors:
                out.write(self.style.ERROR(f"  ! {message}"))
            kept = len(created) + len(updated)
            total = kept + len(skipped) + len(errors)
            # Rows are committed one at a time, deliberately: one bad address in
            # a 200-row import shouldn't block the other 199. Say plainly what
            # was saved so nobody assumes the whole batch was rolled back.
            if dry_run:
                out.write(
                    self.style.ERROR(f"{len(errors)} of {total} rows would be rejected.")
                )
            elif kept:
                out.write(
                    self.style.ERROR(
                        f"{len(errors)} of {total} rows were rejected. The {kept} shown above "
                        "WERE saved. Fix the rejected addresses and re-run the same command -- "
                        "the saved ones are skipped."
                    )
                )
            else:
                out.write(
                    self.style.ERROR(f"{len(errors)} of {total} rows were rejected. Nothing was saved.")
                )
            raise CommandError(f"{len(errors)} row(s) rejected.")

        if not (created or updated or skipped):
            out.write(self.style.WARNING("Nothing to do."))
            return

        out.write("")
        if created:
            out.write(
                "Each new account can now sign in with Google using that exact address. "
                "Password login is disabled for it."
            )

        unassigned = [e for e in (*created, *updated) if not e.affectation_id]
        if unassigned:
            out.write("")
            out.write(
                self.style.WARNING(
                    f"{len(unassigned)} without an affectation -- they can sign in, but cannot "
                    "file a ticket until you assign one in /admin/:"
                )
            )
            for employee in unassigned:
                out.write(self.style.WARNING(f"  ? {employee.matricule}  {employee.email_entreprise}"))

        out.write("")
        out.write(
            "Check nom/prenom/poste/affectation in /admin/ -- anything not given on the "
            "command line was guessed from the email address."
        )
