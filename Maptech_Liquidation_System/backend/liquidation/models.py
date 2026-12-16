from decimal import Decimal
from django.conf import settings
from django.core.validators import FileExtensionValidator
from django.db import models
from .services import compute_breakdown


class TimeStamped(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                   on_delete=models.SET_NULL, related_name="+")
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                   on_delete=models.SET_NULL, related_name="+")
    is_deleted = models.BooleanField(default=False)  # soft delete

    class Meta:
        abstract = True


class Department(TimeStamped):
    name = models.CharField(max_length=120, unique=True)

    def __str__(self):
        return self.name


class Employee(TimeStamped):
    class Role(models.TextChoices):
        ADMIN = "admin", "Administrator"
        EMPLOYEE = "employee", "Employee"
        DEPT_HEAD = "dept_head", "Department Head"
        FINANCE = "finance", "Finance / Accounting"
        AUDITOR = "auditor", "Auditor"

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="employee")
    employee_id = models.CharField(max_length=30, unique=True)
    designation = models.CharField(max_length=120)
    department = models.ForeignKey(Department, on_delete=models.PROTECT, related_name="employees")
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.EMPLOYEE)

    @property
    def full_name(self):
        return self.user.get_full_name() or self.user.username

    def __str__(self):
        return f"{self.employee_id} - {self.full_name}"


class ExpenseCategory(TimeStamped):
    """Admin-configurable (Transportation, Meals, Accommodation, ...)."""
    name = models.CharField(max_length=80, unique=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name_plural = "expense categories"

    def __str__(self):
        return self.name


def next_reference(model, prefix):
    """e.g. LQ-2026-00001. Soft-deleted rows are counted so numbers are never reused."""
    from django.utils import timezone
    year = timezone.localdate().year
    last = (model.objects.filter(reference_no__startswith=f"{prefix}-{year}-")
            .order_by("-reference_no").values_list("reference_no", flat=True).first())
    n = int(last.rsplit("-", 1)[1]) + 1 if last else 1
    return f"{prefix}-{year}-{n:05d}"


class CashAdvance(TimeStamped):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending Dept. Head"
        APPROVED = "approved", "Approved by Dept. Head"
        REJECTED = "rejected", "Rejected"
        DISBURSED = "disbursed", "Disbursed"

    reference_no = models.CharField(max_length=30, unique=True, editable=False)  # e.g. CA-2026-00001
    employee = models.ForeignKey(Employee, on_delete=models.PROTECT, related_name="cash_advances")
    cost_center = models.CharField(max_length=120)
    project_client = models.CharField(max_length=200, blank=True)
    request_date = models.DateField()
    purpose = models.TextField()
    requested_amount = models.DecimalField(max_digits=12, decimal_places=2)
    disbursement_date = models.DateField(null=True, blank=True)
    disbursed_amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    review_remarks = models.TextField(blank=True)

    def save(self, *args, **kwargs):
        if not self.reference_no:
            self.reference_no = next_reference(CashAdvance, "CA")
        super().save(*args, **kwargs)

    def __str__(self):
        return self.reference_no


class Liquidation(TimeStamped):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMITTED = "submitted", "Submitted"
        UNDER_REVIEW = "under_review", "Under Review"
        RETURNED = "returned", "Returned for Correction"
        RESUBMITTED = "resubmitted", "Resubmitted"
        CHECKED = "checked", "Checked"
        AWAITING_SETTLEMENT = "awaiting_settlement", "Awaiting Settlement"
        SETTLED = "settled", "Settled"
        FOR_AUDIT = "for_audit", "For Audit"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"
        COMPLETED = "completed", "Completed"

    EDITABLE_STATUSES = (Status.DRAFT, Status.RETURNED)

    reference_no = models.CharField(max_length=30, unique=True, editable=False)  # LQ-2026-00001
    # A. General information (form header)
    petty_cash_request_fund_no = models.CharField(max_length=50, blank=True)
    cash_advance = models.ForeignKey(CashAdvance, null=True, blank=True, on_delete=models.PROTECT,
                                     related_name="liquidations")
    cash_advance_no = models.CharField(max_length=50, blank=True)  # free text if not linked in system
    employee = models.ForeignKey(Employee, on_delete=models.PROTECT, related_name="liquidations")
    date_filed = models.DateField(null=True, blank=True)
    designation = models.CharField(max_length=120)   # snapshot at filing time
    department_name = models.CharField(max_length=120)
    cost_center = models.CharField(max_length=120, blank=True)
    # C. Breakdown (stored snapshot; always recomputed server-side)
    disbursement_date = models.DateField(null=True, blank=True)
    disbursed_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    total_expense = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    amount_returned = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    amount_to_be_reimbursed = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    status = models.CharField(max_length=24, choices=Status.choices, default=Status.DRAFT)

    def recalculate(self, save=True):
        b = compute_breakdown(self.disbursed_amount, self.expenses.values_list("amount", flat=True))
        self.total_expense = b["total_expense"]
        self.amount_returned = b["amount_returned"]
        self.amount_to_be_reimbursed = b["amount_to_be_reimbursed"]
        if save:
            self.save(update_fields=["total_expense", "amount_returned", "amount_to_be_reimbursed", "updated_at"])
        return b

    @property
    def is_editable(self):
        return self.status in self.EDITABLE_STATUSES

    def save(self, *args, **kwargs):
        if not self.reference_no:
            self.reference_no = next_reference(Liquidation, "LQ")
        super().save(*args, **kwargs)

    def __str__(self):
        return self.reference_no


class Expense(TimeStamped):
    """One row of the Expense Details table."""
    liquidation = models.ForeignKey(Liquidation, on_delete=models.CASCADE, related_name="expenses")
    date = models.DateField(null=True, blank=True)
    company_client = models.CharField(max_length=200, blank=True)
    purpose = models.CharField(max_length=200, blank=True)
    particulars = models.TextField(blank=True)
    transportation_from = models.CharField(max_length=200, blank=True)
    transportation_to = models.CharField(max_length=200, blank=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    expense_type = models.ForeignKey(ExpenseCategory, null=True, blank=True, on_delete=models.PROTECT)
    remarks = models.CharField(max_length=300, blank=True)
    receipt_attached = models.BooleanField(default=False)  # YES / NO checkbox

    class Meta:
        ordering = ["date", "id"]


class SupportingDocument(TimeStamped):
    class DocType(models.TextChoices):
        ITINERARY = "itinerary", "Itinerary Form"
        RECEIPT = "receipt", "Official / Service Invoice Receipt / Acknowledgement Receipt"
        SOA = "soa", "Statement of Account"
        SALES_INVOICE = "sales_invoice", "Sales Invoice / Billing Invoice"
        MINUTES = "minutes", "Minutes of Meeting"
        SERVICE_REPORT = "service_report", "Service Report"
        OCULAR = "ocular", "Ocular Inspection Report"
        PC_REQUEST = "pc_request", "Petty Cash Fund Request"
        PC_VOUCHER = "pc_voucher", "Petty Cash Voucher"
        CA_REQUEST = "ca_request", "Cash Advance Request Form"
        PAYMENT_REQUEST = "payment_request", "Request for Payment"

    liquidation = models.ForeignKey(Liquidation, on_delete=models.CASCADE, related_name="documents")
    expense = models.ForeignKey(Expense, null=True, blank=True, on_delete=models.SET_NULL, related_name="documents")
    doc_type = models.CharField(max_length=30, choices=DocType.choices)
    file = models.FileField(upload_to="liquidation_docs/%Y/%m/", validators=[
        FileExtensionValidator(["pdf", "jpg", "jpeg", "png", "docx", "xlsx"])])
    original_name = models.CharField(max_length=255)
    size = models.PositiveIntegerField(default=0)


class Approval(models.Model):
    """The four signature blocks on the form + status-change history."""
    class Section(models.TextChoices):
        PREPARED = "prepared", "Prepared by"
        CHECKED = "checked", "Checked by (Accounting)"
        RECEIVED = "received", "Received by (for Reimbursement)"
        AUDITED = "audited", "Audited by (Accounting)"

    liquidation = models.ForeignKey(Liquidation, on_delete=models.CASCADE, related_name="approvals")
    section = models.CharField(max_length=10, choices=Section.choices, blank=True)
    printed_name = models.CharField(max_length=150, blank=True)
    designation = models.CharField(max_length=120, blank=True)
    signature = models.FileField(upload_to="signatures/", null=True, blank=True)
    date_signed = models.DateField(null=True, blank=True)
    # audit-trail fields: who / when / what
    action = models.CharField(max_length=40)
    from_status = models.CharField(max_length=24, blank=True)
    to_status = models.CharField(max_length=24, blank=True)
    remarks = models.TextField(blank=True)
    acted_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    acted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["acted_at"]


class Settlement(models.Model):
    liquidation = models.OneToOneField(Liquidation, on_delete=models.PROTECT, related_name="settlement")
    kind = models.CharField(max_length=12, choices=[("returned", "Cash returned"), ("reimbursed", "Reimbursed")])
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    settled_on = models.DateField()
    reference = models.CharField(max_length=60, blank=True)
    recorded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")


class AuditLog(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    action = models.CharField(max_length=60)
    model = models.CharField(max_length=60)
    object_id = models.CharField(max_length=40)
    changes = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
