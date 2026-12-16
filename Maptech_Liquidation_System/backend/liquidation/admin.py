from django.contrib import admin
from .models import (Department, Employee, ExpenseCategory, CashAdvance, Liquidation, Expense,
                     SupportingDocument, Approval, Settlement, AuditLog)
admin.site.register([Department, Employee, ExpenseCategory, CashAdvance, Liquidation, Expense,
                     SupportingDocument, Approval, Settlement, AuditLog])
