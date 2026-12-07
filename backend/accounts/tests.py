from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from liquidation.models import Department, Employee


class AccountSettingsTests(TestCase):
    def setUp(self):
        self.department = Department.objects.create(name="IT Department")
        user_model = get_user_model()
        self.employee_user = user_model.objects.create_user(
            username="employee",
            password="OriginalPass!275",
            first_name="Old",
            last_name="Name",
        )
        Employee.objects.create(
            user=self.employee_user,
            employee_id="EMP-001",
            designation="IT Specialist",
            department=self.department,
            role=Employee.Role.EMPLOYEE,
        )
        self.admin_user = user_model.objects.create_user(username="admin", password="AdminPass!275")
        Employee.objects.create(
            user=self.admin_user,
            employee_id="EMP-ADMIN",
            designation="Administrator",
            department=self.department,
            role=Employee.Role.ADMIN,
        )

    def test_profile_can_update_own_name_and_email(self):
        client = APIClient()
        client.force_authenticate(user=self.employee_user)

        response = client.patch(
            "/api/auth/me/",
            {"first_name": "Updated", "email": "updated@example.com"},
            format="json",
        )

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["full_name"], "Updated Name")
        self.assertEqual(response.data["email"], "updated@example.com")
        self.assertEqual(response.data["role"], Employee.Role.EMPLOYEE)

    def test_non_admin_cannot_list_or_create_users(self):
        client = APIClient()
        client.force_authenticate(user=self.employee_user)

        list_response = client.get("/api/auth/users/")
        create_response = client.post("/api/auth/users/", {}, format="json")

        self.assertEqual(list_response.status_code, 403)
        self.assertEqual(create_response.status_code, 403)

    def test_admin_can_create_account_with_employee_profile(self):
        client = APIClient()
        client.force_authenticate(user=self.admin_user)

        response = client.post(
            "/api/auth/users/",
            {
                "username": "new-employee",
                "password": "StrongPass!5482",
                "first_name": "New",
                "last_name": "Employee",
                "email": "new@example.com",
                "employee_id": "EMP-002",
                "designation": "Analyst",
                "department": self.department.pk,
                "role": Employee.Role.EMPLOYEE,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        user = get_user_model().objects.get(username="new-employee")
        self.assertTrue(user.check_password("MAP2022"))
        self.assertTrue(user.employee.must_change_password)
        self.assertNotIn("password", response.data)
        self.assertEqual(response.data["role"], Employee.Role.EMPLOYEE)
        self.assertEqual(user.employee.employee_id, "EMP-002")
        self.assertEqual(user.employee.role, Employee.Role.EMPLOYEE)

        login = APIClient().post(
            "/api/auth/login/",
            {"username": "new-employee", "password": "MAP2022"},
            format="json",
        )
        self.assertEqual(login.status_code, 200, login.data)
        self.assertTrue(login.data["user"]["must_change_password"])

        user_client = APIClient()
        user_client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")
        self.assertEqual(user_client.get("/api/expense-categories/").status_code, 403)
        self.assertEqual(user_client.get("/api/auth/me/").status_code, 200)
        change = user_client.post(
            "/api/auth/change-password/",
            {"old_password": "MAP2022", "new_password": "SecureNewPass!583"},
            format="json",
        )
        self.assertEqual(change.status_code, 200, change.data)
        user.employee.refresh_from_db()
        self.assertFalse(user.employee.must_change_password)
        self.assertEqual(user_client.get("/api/expense-categories/").status_code, 200)

    def test_admin_can_update_account_role_and_reset_password(self):
        client = APIClient()
        client.force_authenticate(user=self.admin_user)

        response = client.patch(
            f"/api/auth/users/{self.employee_user.pk}/",
            {
                "role": Employee.Role.ACCOUNTING_STAFF,
                "password": "ReplacementPass!6842",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200, response.data)
        self.employee_user.refresh_from_db()
        self.assertTrue(self.employee_user.check_password("ReplacementPass!6842"))
        self.assertEqual(self.employee_user.employee.role, Employee.Role.ACCOUNTING_STAFF)
        self.assertFalse(self.employee_user.employee.must_change_password)

    def test_admin_cannot_assign_removed_role(self):
        client = APIClient()
        client.force_authenticate(user=self.admin_user)

        response = client.patch(
            f"/api/auth/users/{self.employee_user.pk}/",
            {"role": "finance"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.employee_user.employee.role, Employee.Role.EMPLOYEE)

    def test_admin_cannot_remove_own_admin_access(self):
        client = APIClient()
        client.force_authenticate(user=self.admin_user)

        demote = client.patch(
            f"/api/auth/users/{self.admin_user.pk}/",
            {"role": Employee.Role.EMPLOYEE},
            format="json",
        )
        deactivate = client.patch(
            f"/api/auth/users/{self.admin_user.pk}/",
            {"is_active": False},
            format="json",
        )

        self.assertEqual(demote.status_code, 400)
        self.assertEqual(deactivate.status_code, 400)
        self.assertTrue(self.admin_user.is_active)
        self.assertEqual(self.admin_user.employee.role, Employee.Role.ADMIN)
