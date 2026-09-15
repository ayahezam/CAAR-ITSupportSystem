from rest_framework.permissions import BasePermission, SAFE_METHODS


class IsITStaff(BasePermission):
    """
    Technicians and the IT manager. Mapped onto is_staff for now -- swap for a
    dedicated role field/group later if you need finer distinctions than
    'employee' vs 'IT department'.
    """

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_staff)


class IsITManager(BasePermission):
    """
    Only Mourad (or whoever holds that role) can assign and close tickets.
    Mapped onto is_superuser so it's a strict subset of IT staff.
    """

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_superuser)


class IsOwnerOrITStaff(BasePermission):
    """
    Object-level: the employee who submitted a ticket can view it,
    IT staff can view/edit any ticket.
    """

    def has_object_permission(self, request, view, obj):
        if request.user.is_staff:
            return True
        return obj.demandeur_id == request.user.pk


class IsChefOfDemandeur(BasePermission):
    """
    Object-level: only the chef of the ticket's demandeur's own affectation
    may approve/reject it -- not any chef, not IT staff, specifically theirs.
    """

    def has_object_permission(self, request, view, obj):
        demandeur_affectation = obj.demandeur.affectation
        return bool(
            demandeur_affectation
            and demandeur_affectation.chef_id == request.user.pk
        )
