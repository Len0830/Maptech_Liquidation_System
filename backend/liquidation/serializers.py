from decimal import Decimal
from django.db import transaction
from rest_framework import serializers
from accounts.permissions import get_role
from .models import (Department, Employee, ExpenseCategory, CashAdvance, Liquidation,
                     Expense, SupportingDocument, Approval, Settlement)
from .services import compute_breakdown
from .workflow import available_actions as workflow_available_actions

class DepartmentSerializer(serializers.ModelSerializer):
    class Meta: model = Department; fields = ["id","name"]

class ExpenseCategorySerializer(serializers.ModelSerializer):
    class Meta: model = ExpenseCategory; fields = ["id","name","is_active"]

class CashAdvanceSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source="employee.full_name", read_only=True)
    available_actions = serializers.SerializerMethodField()

    class Meta:
        model = CashAdvance
        fields = "__all__"
        read_only_fields = [
            "reference_no", "employee", "status", "disbursement_date", "disbursed_amount",
            "review_remarks", "created_at", "updated_at", "created_by", "updated_by",
        ]

    def validate_requested_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("The requested amount must be greater than zero.")
        return value

    def validate(self, attrs):
        instance = getattr(self, "instance", None)
        cost_center = attrs.get("cost_center", getattr(instance, "cost_center", ""))
        purpose = attrs.get("purpose", getattr(instance, "purpose", ""))
        errors = {}
        if not cost_center or not cost_center.strip():
            errors["cost_center"] = "Enter a cost center."
        if not purpose or not purpose.strip():
            errors["purpose"] = "Enter the purpose of the request."
        if errors:
            raise serializers.ValidationError(errors)
        return attrs

    def get_available_actions(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return []
        role = get_role(request.user)
        if role == Employee.Role.ACCOUNTING_STAFF and obj.employee_id != request.user.employee.id:
            if obj.status == CashAdvance.Status.PENDING:
                return ["approve", "reject"]
        if role == Employee.Role.ACCOUNTING_STAFF and obj.status == CashAdvance.Status.APPROVED:
            return ["disburse"]
        return []

class CashAdvanceReviewSerializer(serializers.Serializer):
    remarks = serializers.CharField(required=False, allow_blank=True, trim_whitespace=True)

class CashAdvanceDisbursementSerializer(serializers.Serializer):
    disbursement_date = serializers.DateField()
    disbursed_amount = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.01"),
    )

class ExpenseSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)
    expense_type_name = serializers.SerializerMethodField()
    class Meta:
        model = Expense
        fields = ["id","date","company_client","purpose","particulars","transportation_from",
                  "transportation_to","amount","expense_type","expense_type_name","remarks","receipt_attached"]

    def get_expense_type_name(self, obj):
        return obj.expense_type.name if obj.expense_type_id else ""

class DocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = SupportingDocument
        fields = ["id","liquidation","expense","doc_type","file","original_name","size","created_at"]
        read_only_fields = ["original_name","size","created_at"]
    def create(self, validated_data):
        f = validated_data["file"]
        validated_data["original_name"] = f.name[:255]
        validated_data["size"] = f.size
        return super().create(validated_data)

class ApprovalSerializer(serializers.ModelSerializer):
    class Meta:
        model = Approval
        fields = ["id","section","printed_name","designation","date_signed","action",
                  "from_status","to_status","remarks","acted_by","acted_at"]
        read_only_fields = fields

class LiquidationSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source="employee.full_name", read_only=True)
    expenses = ExpenseSerializer(many=True, required=False)
    documents = DocumentSerializer(many=True, read_only=True)
    approvals = ApprovalSerializer(many=True, read_only=True)
    total_expense_in_words = serializers.SerializerMethodField()
    settlement_in_words = serializers.SerializerMethodField()
    available_actions = serializers.SerializerMethodField()
    class Meta:
        model = Liquidation
        fields = "__all__"
        read_only_fields = ["reference_no","employee","total_expense","amount_returned","amount_to_be_reimbursed",
                            "designation","department_name","created_at","updated_at","created_by","updated_by"]
    def get_total_expense_in_words(self, obj):
        return compute_breakdown(obj.disbursed_amount, obj.expenses.values_list("amount",flat=True))["total_expense_in_words"]
    def get_settlement_in_words(self, obj):
        return compute_breakdown(obj.disbursed_amount, obj.expenses.values_list("amount",flat=True))["settlement_in_words"]
    def get_available_actions(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return []
        try:
            employee = request.user.employee
        except Employee.DoesNotExist:
            return []
        return workflow_available_actions(obj, employee)
    def validate(self, attrs):
        instance = getattr(self, "instance", None)
        if instance and not instance.is_editable:
            raise serializers.ValidationError("Only draft or returned liquidations can be edited.")
        if not instance and not attrs.get("expenses"):
            raise serializers.ValidationError({"expenses": "Add at least one expense before saving."})
        if instance and "expenses" in attrs and not attrs["expenses"]:
            raise serializers.ValidationError({"expenses": "A liquidation must have at least one expense."})
        if instance and "expenses" not in attrs and not instance.expenses.exists():
            raise serializers.ValidationError({"expenses": "A liquidation must have at least one expense."})
        return attrs
    def create(self, validated_data):
        expenses = validated_data.pop("expenses", [])
        request = self.context["request"]
        validated_data["employee"] = request.user.employee
        validated_data.setdefault("designation", request.user.employee.designation)
        validated_data.setdefault("department_name", request.user.employee.department.name)
        validated_data.setdefault("cost_center", "")
        validated_data.setdefault("created_by", request.user)
        obj = Liquidation.objects.create(**validated_data)
        for expense in expenses:
            Expense.objects.create(liquidation=obj, **expense)
        obj.recalculate()
        return obj
    @transaction.atomic
    def update(self, instance, validated_data):
        expenses = validated_data.pop("expenses", None)
        for key,value in validated_data.items():
            setattr(instance,key,value)
        instance.updated_by = self.context["request"].user
        instance.save()
        if expenses is not None:
            retained_ids = []
            for expense in expenses:
                expense_id = expense.pop("id", None)
                if expense_id is None:
                    created_expense = Expense.objects.create(liquidation=instance, **expense)
                    retained_ids.append(created_expense.pk)
                    continue
                try:
                    current = instance.expenses.get(pk=expense_id)
                except Expense.DoesNotExist as exc:
                    raise serializers.ValidationError(
                        {"expenses": f"Expense {expense_id} does not belong to this liquidation."}
                    ) from exc
                for key, value in expense.items():
                    setattr(current, key, value)
                current.save()
                retained_ids.append(current.pk)
            instance.expenses.exclude(pk__in=retained_ids).delete()
        instance.recalculate()
        return instance

class SettlementSerializer(serializers.ModelSerializer):
    class Meta: model = Settlement; fields = "__all__"; read_only_fields = ["recorded_by"]
