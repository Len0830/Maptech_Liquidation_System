from rest_framework.permissions import BasePermission
from liquidation.models import Employee


class MustChangePasswordPermission(BasePermission):
    message = "You must change your temporary password before continuing."

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return True
        try:
            employee = user.employee
        except (AttributeError, Employee.DoesNotExist):
            return True
        if not employee.must_change_password:
            return True
        return request.method in getattr(view, "password_change_allowed_methods", ())


def get_role(user):
    """A superuser without an employee profile is treated as admin."""
    try:
        employee = user.employee
    except (AttributeError, Employee.DoesNotExist):
        employee = None
    if employee:
        return employee.role
    return Employee.Role.ADMIN if user.is_superuser else None

def has_role(*roles):
    class HasRole(BasePermission):
        message = "You do not have permission to perform this action."
        def has_permission(self, request, view):
            return bool(request.user and request.user.is_authenticated and get_role(request.user) in roles)
    return HasRole
