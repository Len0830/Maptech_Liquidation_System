from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from liquidation.models import Department, Employee, ExpenseCategory


class Command(BaseCommand):
    help = "Create demo accounts for all application roles"

    def add_arguments(self, parser):
        parser.add_argument(
            "--password",
            default="Demo@123",
            help="Password for every demo account (default: Demo@123)",
        )

    def handle(self, *args, **options):
        password = options["password"]
        department, _ = Department.objects.get_or_create(name="IT Department")

        for name in ("Transportation", "Meals", "Accommodation", "Supplies", "Others"):
            ExpenseCategory.objects.get_or_create(name=name)

        demos = [
            ("admin", "Administrator", "EMP-ADMIN", Employee.Role.ADMIN, True),
            ("employee", "Demo Employee", "EMP-001", Employee.Role.EMPLOYEE, False),
            ("dept_head", "Demo Department Head", "EMP-HEAD", Employee.Role.DEPT_HEAD, False),
            ("finance", "Demo Finance", "EMP-FIN", Employee.Role.FINANCE, False),
            ("auditor", "Demo Auditor", "EMP-AUD", Employee.Role.AUDITOR, False),
        ]

        User = get_user_model()
        for username, full_name, employee_id, role, is_admin in demos:
            user, _ = User.objects.get_or_create(username=username)
            user.first_name = full_name
            user.is_active = True
            user.is_staff = is_admin
            user.is_superuser = is_admin
            user.set_password(password)
            user.save()

            Employee.objects.update_or_create(
                user=user,
                defaults={
                    "employee_id": employee_id,
                    "designation": full_name,
                    "department": department,
                    "role": role,
                },
            )

        self.stdout.write(self.style.SUCCESS("Created demo accounts for all roles"))
        self.stdout.write("Password: " + password)
