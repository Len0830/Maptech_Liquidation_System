from rest_framework.permissions import BasePermission
from liquidation.models import Employee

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
