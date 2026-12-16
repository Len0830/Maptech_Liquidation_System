import unittest
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient
from .models import (
    AuditLog, CashAdvance, Department, Employee, Expense, ExpenseCategory,
    Liquidation, SupportingDocument,
)
from .services import amount_in_words, compute_breakdown


class SampleFormTests(unittest.TestCase):
    """Reproduces the figures on Seph-Sample_Liquidation.pdf."""
    AMOUNTS = ["22", "25", "13", "20", "50", "20", "13", "13", "20", "20", "13", "13", "20", "50", "20", "13"]

    def test_sample_breakdown(self):
        b = compute_breakdown("1000", self.AMOUNTS)
        self.assertEqual(b["total_expense"], Decimal("345.00"))
        self.assertEqual(b["amount_returned"], Decimal("655.00"))
        self.assertEqual(b["amount_to_be_reimbursed"], Decimal("0.00"))
        self.assertEqual(b["total_expense_in_words"], "THREE HUNDRED FORTY-FIVE PESOS ONLY")
        self.assertEqual(b["settlement_in_words"], "SIX HUNDRED FIFTY-FIVE PESOS ONLY")

    def test_reimbursement(self):
        b = compute_breakdown("300", self.AMOUNTS)
        self.assertEqual(b["amount_to_be_reimbursed"], Decimal("45.00"))
        self.assertEqual(b["amount_returned"], Decimal("0.00"))

    def test_equal(self):
        b = compute_breakdown("345", self.AMOUNTS)
        self.assertEqual((b["amount_returned"], b["amount_to_be_reimbursed"]), (0, 0))

    def test_words_edge_cases(self):
        self.assertEqual(amount_in_words("1"), "ONE PESO ONLY")
        self.assertEqual(amount_in_words("1250.50"), "ONE THOUSAND TWO HUNDRED FIFTY PESOS AND 50/100 ONLY")
        self.assertEqual(amount_in_words("0"), "ZERO PESOS ONLY")


class LiquidationCreationTests(TestCase):
    def test_create_draft_populates_employee_snapshot_fields(self):
        user = get_user_model().objects.create_user(username="employee", password="test-pass")
        department = Department.objects.create(name="IT Department")
        Employee.objects.create(
            user=user,
            employee_id="EMP-001",
            designation="IT Specialist",
            department=department,
        )
        client = APIClient()
        client.force_authenticate(user=user)

        response = client.post(
            "/api/liquidations/",
            {
                "date_filed": "2026-12-02",
                "disbursed_amount": "100.00",
                "cost_center": "IT",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["designation"], "IT Specialist")
        self.assertEqual(response.data["department_name"], "IT Department")
        self.assertTrue(Liquidation.objects.filter(created_by=user).exists())
        self.assertIn("submit", response.data["available_actions"])


class LiquidationRecordTests(TestCase):
    def setUp(self):
        self.department = Department.objects.create(name="IT Department")
        self.category = ExpenseCategory.objects.create(name="Transportation")
        user_model = get_user_model()
        self.employee_user = user_model.objects.create_user(username="employee", password="test-pass")
        self.employee = Employee.objects.create(
            user=self.employee_user,
            employee_id="EMP-001",
            designation="IT Specialist",
            department=self.department,
            role=Employee.Role.EMPLOYEE,
        )
        self.finance_user = user_model.objects.create_user(username="finance", password="test-pass")
        Employee.objects.create(
            user=self.finance_user,
            employee_id="EMP-FIN",
            designation="Accountant",
            department=self.department,
            role=Employee.Role.FINANCE,
        )

    def test_import_export_endpoints_are_removed(self):
        liquidation = Liquidation.objects.create(
            employee=self.employee,
            date_filed="2026-11-27",
            designation=self.employee.designation,
            department_name=self.department.name,
            cost_center="QMMC",
        )
        client = APIClient()
        client.force_authenticate(user=self.finance_user)

        paths = [
            "/api/liquidations/export/?export_format=csv",
            "/api/liquidations/import-template/",
            "/api/liquidations/import/",
            f"/api/liquidations/{liquidation.pk}/export/",
        ]
        for path in paths:
            with self.subTest(path=path):
                self.assertEqual(client.get(path).status_code, 404)

    def test_expense_update_preserves_existing_expense_id(self):
        liquidation = Liquidation.objects.create(
            employee=self.employee,
            date_filed="2026-11-27",
            designation=self.employee.designation,
            department_name=self.department.name,
            cost_center="QMMC",
        )
        expense = Expense.objects.create(
            liquidation=liquidation,
            date="2026-11-27",
            company_client="QMMC",
            purpose="Original purpose",
            particulars="Original particulars",
            amount="22.00",
            expense_type=self.category,
        )
        client = APIClient()
        client.force_authenticate(user=self.employee_user)

        response = client.patch(
            f"/api/liquidations/{liquidation.pk}/",
            {
                "expenses": [{
                    "id": expense.pk,
                    "date": "2026-11-27",
                    "company_client": "QMMC",
                    "purpose": "Updated purpose",
                    "particulars": "Updated particulars",
                    "amount": "25.00",
                    "expense_type": self.category.pk,
                    "receipt_attached": False,
                }],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(Expense.objects.filter(pk=expense.pk).count(), 1)
        expense.refresh_from_db()
        self.assertEqual(expense.purpose, "Updated purpose")

    def test_employee_cannot_upload_receipt_to_another_employee(self):
        other_user = get_user_model().objects.create_user(username="other", password="test-pass")
        other_employee = Employee.objects.create(
            user=other_user,
            employee_id="EMP-002",
            designation="Engineer",
            department=self.department,
        )
        other_liquidation = Liquidation.objects.create(
            employee=other_employee,
            date_filed="2026-11-27",
            designation=other_employee.designation,
            department_name=self.department.name,
            cost_center="Other",
        )
        client = APIClient()
        client.force_authenticate(user=self.employee_user)

        response = client.post(
            "/api/documents/",
            {
                "liquidation": other_liquidation.pk,
                "doc_type": "receipt",
                "file": SimpleUploadedFile("receipt.pdf", b"receipt"),
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 403)


class RoleScopedWorkspaceTests(TestCase):
    def setUp(self):
        user_model = get_user_model()
        self.department = Department.objects.create(name="Operations")
        self.other_department = Department.objects.create(name="Finance")
        self.department_head, self.head_employee = self.create_employee(
            user_model, "dept-head", "EMP-HEAD", self.department, Employee.Role.DEPT_HEAD
        )
        self.teammate_user, self.teammate = self.create_employee(
            user_model, "teammate", "EMP-TEAM", self.department, Employee.Role.EMPLOYEE
        )
        self.outside_user, self.outside_employee = self.create_employee(
            user_model, "outside", "EMP-OUT", self.other_department, Employee.Role.EMPLOYEE
        )
        self.auditor_user, self.auditor = self.create_employee(
            user_model, "auditor", "EMP-AUDIT", self.other_department, Employee.Role.AUDITOR
        )

        self.records = {}
        for employee in (self.head_employee, self.teammate, self.outside_employee):
            advance = CashAdvance.objects.create(
                employee=employee,
                cost_center="Operations",
                request_date="2026-01-10",
                purpose="Travel",
                requested_amount="100.00",
            )
            liquidation = Liquidation.objects.create(
                employee=employee,
                date_filed="2026-01-11",
                designation=employee.designation,
                department_name=employee.department.name,
                cost_center="Operations",
            )
            document = SupportingDocument.objects.create(
                liquidation=liquidation,
                doc_type=SupportingDocument.DocType.RECEIPT,
                file="liquidation_docs/receipt.pdf",
                original_name="receipt.pdf",
                size=10,
            )
            self.records[employee.pk] = {
                "advance": advance,
                "liquidation": liquidation,
                "document": document,
            }

    def create_employee(self, user_model, username, employee_id, department, role):
        user = user_model.objects.create_user(username=username, password="test-pass")
        employee = Employee.objects.create(
            user=user,
            employee_id=employee_id,
            designation="Staff",
            department=department,
            role=role,
        )
        return user, employee

    def response_ids(self, client, path):
        response = client.get(path)
        self.assertEqual(response.status_code, 200, response.data)
        data = response.data.get("results", response.data) if isinstance(response.data, dict) else response.data
        return {record["id"] for record in data}

    def test_department_head_sees_only_department_records(self):
        client = APIClient()
        client.force_authenticate(user=self.department_head)
        in_department = {self.head_employee.pk, self.teammate.pk}

        self.assertEqual(
            self.response_ids(client, "/api/employees/"),
            in_department,
        )
        for endpoint, record_type in (
            ("/api/cash-advances/", "advance"),
            ("/api/liquidations/", "liquidation"),
            ("/api/documents/", "document"),
        ):
            with self.subTest(endpoint=endpoint):
                expected = {self.records[employee_id][record_type].pk for employee_id in in_department}
                self.assertEqual(self.response_ids(client, endpoint), expected)

    def test_auditor_can_review_organization_records(self):
        client = APIClient()
        client.force_authenticate(user=self.auditor_user)

        self.assertEqual(
            self.response_ids(client, "/api/cash-advances/"),
            {record["advance"].pk for record in self.records.values()},
        )
        self.assertEqual(
            self.response_ids(client, "/api/liquidations/"),
            {record["liquidation"].pk for record in self.records.values()},
        )
        self.assertEqual(
            self.response_ids(client, "/api/documents/"),
            {record["document"].pk for record in self.records.values()},
        )

    def test_employee_cash_advance_request_is_linked_to_their_profile(self):
        client = APIClient()
        client.force_authenticate(user=self.teammate_user)

        response = client.post(
            "/api/cash-advances/",
            {
                "cost_center": "Operations",
                "project_client": "Field visit",
                "request_date": "2026-12-02",
                "purpose": "Transportation",
                "requested_amount": "250.00",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["employee"], self.teammate.pk)
        self.assertEqual(response.data["status"], CashAdvance.Status.PENDING)

    def test_cash_advance_rejects_missing_core_data(self):
        client = APIClient()
        client.force_authenticate(user=self.teammate_user)

        response = client.post(
            "/api/cash-advances/",
            {
                "cost_center": " ",
                "request_date": "2026-12-02",
                "purpose": " ",
                "requested_amount": "0.00",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("cost_center", response.data)
        self.assertIn("purpose", response.data)
        self.assertIn("requested_amount", response.data)


class CashAdvanceWorkflowTests(TestCase):
    def setUp(self):
        user_model = get_user_model()
        self.department = Department.objects.create(name="Operations")
        self.other_department = Department.objects.create(name="Finance")
        self.head_user, self.head = self.create_employee(
            user_model, "cash-head", "EMP-CA-HEAD", self.department, Employee.Role.DEPT_HEAD
        )
        self.employee_user, self.employee = self.create_employee(
            user_model, "cash-employee", "EMP-CA-EMP", self.department, Employee.Role.EMPLOYEE
        )
        self.other_employee_user, self.other_employee = self.create_employee(
            user_model, "cash-outside", "EMP-CA-OUT", self.other_department, Employee.Role.EMPLOYEE
        )
        self.finance_user, self.finance = self.create_employee(
            user_model, "cash-finance", "EMP-CA-FIN", self.department, Employee.Role.FINANCE
        )
        self.auditor_user, self.auditor = self.create_employee(
            user_model, "cash-auditor", "EMP-CA-AUD", self.department, Employee.Role.AUDITOR
        )
        self.advance = self.create_advance(self.employee)

    def create_employee(self, user_model, username, employee_id, department, role):
        user = user_model.objects.create_user(username=username, password="test-pass")
        employee = Employee.objects.create(
            user=user,
            employee_id=employee_id,
            designation="Staff",
            department=department,
            role=role,
        )
        return user, employee

    def create_advance(self, employee, status=CashAdvance.Status.PENDING):
        return CashAdvance.objects.create(
            employee=employee,
            cost_center="Operations",
            request_date="2026-12-01",
            purpose="Field visit",
            requested_amount="500.00",
            status=status,
        )

    def test_department_head_approves_only_pending_department_requests(self):
        outside_advance = self.create_advance(self.other_employee)
        client = APIClient()
        client.force_authenticate(user=self.head_user)

        response = client.get(f"/api/cash-advances/{self.advance.pk}/")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["available_actions"], ["approve", "reject"])

        approved = client.post(f"/api/cash-advances/{self.advance.pk}/approve/", {}, format="json")
        self.assertEqual(approved.status_code, 200, approved.data)
        self.assertEqual(approved.data["status"], CashAdvance.Status.APPROVED)
        self.assertEqual(approved.data["available_actions"], [])
        self.assertTrue(AuditLog.objects.filter(action="cash_advance.approve", user=self.head_user).exists())

        outside_response = client.post(f"/api/cash-advances/{outside_advance.pk}/approve/", {}, format="json")
        self.assertEqual(outside_response.status_code, 404)

        repeated_approval = client.post(f"/api/cash-advances/{self.advance.pk}/approve/", {}, format="json")
        self.assertEqual(repeated_approval.status_code, 400)

    def test_department_head_rejection_requires_a_reason(self):
        client = APIClient()
        client.force_authenticate(user=self.head_user)

        missing_reason = client.post(f"/api/cash-advances/{self.advance.pk}/reject/", {}, format="json")
        self.assertEqual(missing_reason.status_code, 400)
        self.assertIn("remarks", missing_reason.data)

        rejected = client.post(
            f"/api/cash-advances/{self.advance.pk}/reject/",
            {"remarks": "Insufficient trip details"},
            format="json",
        )
        self.assertEqual(rejected.status_code, 200, rejected.data)
        self.assertEqual(rejected.data["status"], CashAdvance.Status.REJECTED)
        self.assertEqual(rejected.data["review_remarks"], "Insufficient trip details")

    def test_department_head_cannot_review_their_own_request(self):
        own_advance = self.create_advance(self.head)
        client = APIClient()
        client.force_authenticate(user=self.head_user)

        response = client.get(f"/api/cash-advances/{own_advance.pk}/")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["available_actions"], [])
        approval = client.post(f"/api/cash-advances/{own_advance.pk}/approve/", {}, format="json")
        self.assertEqual(approval.status_code, 403)

    def test_finance_records_disbursement_only_for_approved_requests(self):
        self.advance.status = CashAdvance.Status.APPROVED
        self.advance.save(update_fields=["status"])
        client = APIClient()
        client.force_authenticate(user=self.finance_user)

        invalid = client.post(
            f"/api/cash-advances/{self.advance.pk}/disburse/",
            {"disbursement_date": "2026-12-02", "disbursed_amount": "0.00"},
            format="json",
        )
        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(invalid.data["disbursed_amount"][0].code, "min_value")

        disbursed = client.post(
            f"/api/cash-advances/{self.advance.pk}/disburse/",
            {"disbursement_date": "2026-12-02", "disbursed_amount": "450.00"},
            format="json",
        )
        self.assertEqual(disbursed.status_code, 200, disbursed.data)
        self.assertEqual(disbursed.data["status"], CashAdvance.Status.DISBURSED)
        self.assertEqual(disbursed.data["disbursed_amount"], "450.00")
        self.assertTrue(AuditLog.objects.filter(action="cash_advance.disburse", user=self.finance_user).exists())

    def test_other_roles_cannot_create_or_transition_cash_advances(self):
        client = APIClient()
        client.force_authenticate(user=self.head_user)
        create_response = client.post(
            "/api/cash-advances/",
            {
                "cost_center": "Operations",
                "request_date": "2026-12-02",
                "purpose": "Travel",
                "requested_amount": "100.00",
            },
            format="json",
        )
        self.assertEqual(create_response.status_code, 403)

        client.force_authenticate(user=self.finance_user)
        finance_approval = client.post(f"/api/cash-advances/{self.advance.pk}/approve/", {}, format="json")
        self.assertEqual(finance_approval.status_code, 403)

        client.force_authenticate(user=self.employee_user)
        employee_update = client.patch(
            f"/api/cash-advances/{self.advance.pk}/",
            {"requested_amount": "25.00"},
            format="json",
        )
        self.assertEqual(employee_update.status_code, 405)

        client.force_authenticate(user=self.auditor_user)
        auditor_disbursement = client.post(
            f"/api/cash-advances/{self.advance.pk}/disburse/",
            {"disbursement_date": "2026-12-02", "disbursed_amount": "100.00"},
            format="json",
        )
        self.assertEqual(auditor_disbursement.status_code, 403)


class LiquidationSubmissionValidationTests(TestCase):
    def setUp(self):
        self.department = Department.objects.create(name="Operations")
        self.category = ExpenseCategory.objects.create(name="Transportation")
        self.user = get_user_model().objects.create_user(username="submitter", password="test-pass")
        self.employee = Employee.objects.create(
            user=self.user,
            employee_id="EMP-SUBMIT",
            designation="Staff",
            department=self.department,
            role=Employee.Role.EMPLOYEE,
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_incomplete_draft_saves_but_submission_requires_complete_expense(self):
        response = self.client.post(
            "/api/liquidations/",
            {
                "date_filed": None,
                "cost_center": "",
                "disbursed_amount": "0.00",
                "expenses": [{
                    "date": None,
                    "company_client": "",
                    "purpose": "",
                    "particulars": "",
                    "amount": None,
                    "expense_type": None,
                    "receipt_attached": False,
                }],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        liquidation_id = response.data["id"]
        expense_id = response.data["expenses"][0]["id"]

        submit_response = self.client.post(
            f"/api/liquidations/{liquidation_id}/transition/",
            {"action": "submit"},
            format="json",
        )
        self.assertEqual(submit_response.status_code, 400)
        self.assertIn("date_filed", submit_response.data)
        self.assertIn("cost_center", submit_response.data)
        self.assertIn("expenses", submit_response.data)

        update_response = self.client.patch(
            f"/api/liquidations/{liquidation_id}/",
            {
                "date_filed": "2026-12-02",
                "cost_center": "Operations",
                "expenses": [{
                    "id": expense_id,
                    "date": "2026-12-02",
                    "company_client": "Maptech",
                    "purpose": "Field visit",
                    "particulars": "Transportation",
                    "amount": "125.00",
                    "expense_type": self.category.pk,
                    "receipt_attached": False,
                }],
            },
            format="json",
        )
        self.assertEqual(update_response.status_code, 200, update_response.data)

        completed_submit = self.client.post(
            f"/api/liquidations/{liquidation_id}/transition/",
            {"action": "submit"},
            format="json",
        )
        self.assertEqual(completed_submit.status_code, 200, completed_submit.data)
        self.assertEqual(completed_submit.data["status"], Liquidation.Status.SUBMITTED)


if __name__ == "__main__":
    unittest.main()
