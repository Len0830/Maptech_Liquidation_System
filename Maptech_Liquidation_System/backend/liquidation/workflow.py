"""Liquidation status workflow. Every change is role-checked, atomic, and logged."""
from django.core.exceptions import PermissionDenied
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from .models import Approval, AuditLog, Employee, Liquidation

S, R = Liquidation.Status, Employee.Role

# action -> {from_status: (to_status, roles allowed)}
# NOTE: who performs the audit step (Accounting vs Auditor) is configurable - confirm with Maptech.
TRANSITIONS = {
    "submit":        {S.DRAFT: (S.SUBMITTED, {R.EMPLOYEE})},
    "start_review":  {S.SUBMITTED: (S.UNDER_REVIEW, {R.FINANCE}), S.RESUBMITTED: (S.UNDER_REVIEW, {R.FINANCE})},
    "return":        {S.UNDER_REVIEW: (S.RETURNED, {R.FINANCE}), S.FOR_AUDIT: (S.RETURNED, {R.FINANCE, R.AUDITOR})},
    "resubmit":      {S.RETURNED: (S.RESUBMITTED, {R.EMPLOYEE})},
    "reject":        {S.UNDER_REVIEW: (S.REJECTED, {R.FINANCE})},
    "check":         {S.UNDER_REVIEW: (S.CHECKED, {R.FINANCE})},
    "await_settlement": {S.CHECKED: (S.AWAITING_SETTLEMENT, {R.FINANCE})},
    "settle":        {S.AWAITING_SETTLEMENT: (S.SETTLED, {R.FINANCE})},
    "send_to_audit": {S.SETTLED: (S.FOR_AUDIT, {R.FINANCE})},
    "approve":       {S.FOR_AUDIT: (S.APPROVED, {R.FINANCE, R.AUDITOR})},
    "complete":      {S.APPROVED: (S.COMPLETED, {R.FINANCE, R.AUDITOR})},
}
# Which signature block each action completes
SIGNATURE_FOR_ACTION = {"submit": "prepared", "resubmit": "prepared", "check": "checked",
                        "settle": "received", "approve": "audited"}
NEEDS_REMARKS = {"return", "reject"}

def validate_submission(liq):
    errors = {}
    if not liq.date_filed:
        errors["date_filed"] = "Enter the date filed."
    if not (liq.cost_center or "").strip():
        errors["cost_center"] = "Enter a cost center."
    if liq.disbursed_amount is None or liq.disbursed_amount < 0:
        errors["disbursed_amount"] = "Enter a valid disbursed amount."

    expenses = list(liq.expenses.all())
    if not expenses:
        errors["expenses"] = "Add at least one expense before submitting."
    else:
        for index, expense in enumerate(expenses, start=1):
            missing = []
            if not expense.date:
                missing.append("date")
            if not (expense.company_client or "").strip():
                missing.append("company / client")
            if not (expense.purpose or "").strip():
                missing.append("purpose")
            if not (expense.particulars or "").strip():
                missing.append("particulars")
            if expense.amount is None or expense.amount <= 0:
                missing.append("amount greater than zero")
            if not expense.expense_type_id:
                missing.append("expense type")
            if missing:
                errors.setdefault("expenses", []).append(
                    f"Expense {index} requires {', '.join(missing)}."
                )

    if errors:
        raise ValidationError(errors)


def available_actions(liq, employee):
    out = []
    for action, rules in TRANSITIONS.items():
        rule = rules.get(liq.status)
        if rule and employee.role in rule[1]:
            if action in ("submit", "resubmit") and liq.employee_id != employee.id:
                continue
            out.append(action)
    return out


@transaction.atomic
def transition(liq: Liquidation, action: str, actor, remarks: str = ""):
    employee = getattr(actor, "employee", None)
    if employee is None:
        raise PermissionDenied("Your user account has no employee profile.")
    liq = Liquidation.objects.select_for_update().get(pk=liq.pk)
    rule = TRANSITIONS.get(action, {}).get(liq.status)
    if not rule:
        raise ValidationError(f"'{action}' is not allowed while status is '{liq.status}'.")
    to_status, roles = rule
    if employee.role not in roles:
        raise PermissionDenied("Your role cannot perform this action.")
    if action in ("submit", "resubmit") and liq.employee_id != employee.id:
        raise PermissionDenied("Only the preparer can submit this liquidation.")
    if action in NEEDS_REMARKS and not remarks.strip():
        raise ValidationError("Remarks are required when returning or rejecting.")
    if action in ("submit", "resubmit"):
        validate_submission(liq)
        liq.recalculate()

    from_status = liq.status
    liq.status = to_status
    liq.updated_by = actor
    liq.save(update_fields=["status", "updated_by", "updated_at"])

    section = SIGNATURE_FOR_ACTION.get(action, "")
    Approval.objects.create(
        liquidation=liq, section=section, action=action, from_status=from_status, to_status=to_status,
        remarks=remarks, acted_by=actor, printed_name=employee.full_name, designation=employee.designation,
        date_signed=timezone.localdate() if section else None)
    AuditLog.objects.create(user=actor, action=f"liquidation.{action}", model="Liquidation",
                            object_id=str(liq.pk), changes={"from": from_status, "to": to_status})
    return liq
