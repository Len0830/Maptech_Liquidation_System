from rest_framework import viewsets
from rest_framework.decorators import action
from django.db import transaction
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError
from .models import Department, Employee, ExpenseCategory, CashAdvance, Liquidation, SupportingDocument, AuditLog
from .serializers import (DepartmentSerializer, ExpenseCategorySerializer,
                          CashAdvanceSerializer, CashAdvanceReviewSerializer,
                          CashAdvanceDisbursementSerializer, LiquidationSerializer, DocumentSerializer)
from accounts.permissions import get_role
from .workflow import transition, available_actions

class AuditMixin:
    def perform_create(self, serializer):
        obj = serializer.save(created_by=self.request.user) if hasattr(serializer.Meta.model, "created_by") else serializer.save()
        AuditLog.objects.create(user=self.request.user, action=f"{serializer.Meta.model.__name__.lower()}.create",
                                model=serializer.Meta.model.__name__, object_id=str(obj.pk))
    def perform_update(self, serializer):
        obj = serializer.save(updated_by=self.request.user) if hasattr(serializer.Meta.model, "updated_by") else serializer.save()
        AuditLog.objects.create(user=self.request.user, action=f"{serializer.Meta.model.__name__.lower()}.update",
                                model=serializer.Meta.model.__name__, object_id=str(obj.pk))

class DepartmentViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Department.objects.filter(is_deleted=False).order_by("name")
    serializer_class = DepartmentSerializer

class ExpenseCategoryViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = ExpenseCategory.objects.filter(is_active=True).order_by("name")
    serializer_class = ExpenseCategorySerializer

class CashAdvanceViewSet(AuditMixin, viewsets.ModelViewSet):
    serializer_class = CashAdvanceSerializer
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        qs = CashAdvance.objects.select_related("employee","employee__department").filter(employee__is_deleted=False)
        role = get_role(self.request.user)
        if role in (Employee.Role.ADMIN, Employee.Role.ACCOUNTING_STAFF):
            return qs
        try:
            employee = self.request.user.employee
            return qs.filter(employee=employee)
        except Employee.DoesNotExist: return qs.none()

    def perform_create(self, serializer):
        if get_role(self.request.user) != Employee.Role.EMPLOYEE:
            raise PermissionDenied("Only employee accounts can request cash advances.")
        try: emp = self.request.user.employee
        except Employee.DoesNotExist: raise PermissionDenied("Create an employee profile before requesting cash advances.")
        serializer.save(employee=emp, created_by=self.request.user)

    def _review(self, request, pk, new_status, action_name):
        if get_role(request.user) != Employee.Role.ACCOUNTING_STAFF:
            raise PermissionDenied("Only Accounting Staff can review cash advance requests.")
        review_serializer = CashAdvanceReviewSerializer(data=request.data)
        review_serializer.is_valid(raise_exception=True)
        remarks = review_serializer.validated_data.get("remarks", "")
        if new_status == CashAdvance.Status.REJECTED and not remarks:
            raise ValidationError({"remarks": "A reason is required when rejecting a cash advance."})

        advance = self.get_object()
        advance = CashAdvance.objects.select_for_update().get(pk=advance.pk)
        if advance.employee_id == request.user.employee.id:
            raise PermissionDenied("You cannot review your own cash advance request.")
        if advance.status != CashAdvance.Status.PENDING:
            raise ValidationError({"status": "Only pending requests can be reviewed."})
        previous_status = advance.status
        advance.status = new_status
        advance.review_remarks = remarks
        advance.updated_by = request.user
        advance.save(update_fields=["status", "review_remarks", "updated_by", "updated_at"])
        AuditLog.objects.create(
            user=request.user,
            action=f"cash_advance.{action_name}",
            model="CashAdvance",
            object_id=str(advance.pk),
            changes={"from": previous_status, "to": new_status, "remarks": remarks},
        )
        return Response(self.get_serializer(advance).data)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def approve(self, request, pk=None):
        return self._review(request, pk, CashAdvance.Status.APPROVED, "approve")

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def reject(self, request, pk=None):
        return self._review(request, pk, CashAdvance.Status.REJECTED, "reject")

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def disburse(self, request, pk=None):
        if get_role(request.user) != Employee.Role.ACCOUNTING_STAFF:
            raise PermissionDenied("Only Accounting Staff can disburse approved cash advances.")
        disbursement_serializer = CashAdvanceDisbursementSerializer(data=request.data)
        disbursement_serializer.is_valid(raise_exception=True)
        advance = self.get_object()
        advance = CashAdvance.objects.select_for_update().get(pk=advance.pk)
        if advance.status != CashAdvance.Status.APPROVED:
            raise ValidationError({"status": "Only approved requests can be disbursed."})
        previous_status = advance.status
        advance.status = CashAdvance.Status.DISBURSED
        advance.disbursement_date = disbursement_serializer.validated_data["disbursement_date"]
        advance.disbursed_amount = disbursement_serializer.validated_data["disbursed_amount"]
        advance.updated_by = request.user
        advance.save(update_fields=[
            "status", "disbursement_date", "disbursed_amount", "updated_by", "updated_at",
        ])
        AuditLog.objects.create(
            user=request.user,
            action="cash_advance.disburse",
            model="CashAdvance",
            object_id=str(advance.pk),
            changes={
                "from": previous_status,
                "to": advance.status,
                "disbursement_date": advance.disbursement_date.isoformat(),
                "disbursed_amount": str(advance.disbursed_amount),
            },
        )
        return Response(self.get_serializer(advance).data)

class LiquidationViewSet(AuditMixin, viewsets.ModelViewSet):
    serializer_class = LiquidationSerializer

    def get_queryset(self):
        qs = Liquidation.objects.select_related("employee","employee__department").prefetch_related("expenses","documents","approvals")
        role = get_role(self.request.user)
        if role in (Employee.Role.ADMIN, Employee.Role.ACCOUNTING_STAFF):
            return qs
        try:
            employee = self.request.user.employee
            return qs.filter(employee=employee)
        except Employee.DoesNotExist: return qs.none()

    @transaction.atomic
    def perform_destroy(self, instance):
        instance = Liquidation.objects.select_for_update().get(pk=instance.pk)
        try:
            employee = self.request.user.employee
        except Employee.DoesNotExist:
            raise PermissionDenied("Your user account has no employee profile.")
        if employee.role != Employee.Role.EMPLOYEE or instance.employee_id != employee.id:
            raise PermissionDenied("You can only delete your own draft liquidations.")
        if instance.status != Liquidation.Status.DRAFT:
            raise ValidationError("Only draft liquidations can be deleted.")

        liquidation_id = instance.pk
        reference_no = instance.reference_no
        instance.delete()
        AuditLog.objects.create(
            user=self.request.user,
            action="liquidation.delete",
            model="Liquidation",
            object_id=str(liquidation_id),
            changes={"reference_no": reference_no, "status": Liquidation.Status.DRAFT},
        )

    def get_serializer_context(self):
        return super().get_serializer_context()
    @action(detail=True, methods=["get"])
    def actions(self, request, pk=None):
        obj = self.get_object()
        try: emp = request.user.employee
        except Employee.DoesNotExist: return Response({"actions":[]})
        return Response({"actions":available_actions(obj,emp)})
    @action(detail=True, methods=["post"])
    def transition(self, request, pk=None):
        obj = self.get_object()
        updated = transition(obj, request.data.get("action",""), request.user, request.data.get("remarks",""))
        return Response(self.get_serializer(updated).data)

class DocumentViewSet(viewsets.ModelViewSet):
    queryset = SupportingDocument.objects.select_related("liquidation")
    serializer_class = DocumentSerializer
    def get_queryset(self):
        qs = super().get_queryset()
        role = get_role(self.request.user)
        if role in (Employee.Role.ADMIN, Employee.Role.ACCOUNTING_STAFF): return qs
        try:
            employee = self.request.user.employee
            return qs.filter(liquidation__employee=employee)
        except Employee.DoesNotExist: return qs.none()
    def perform_create(self, serializer):
        liquidation = serializer.validated_data["liquidation"]
        expense = serializer.validated_data.get("expense")
        role = get_role(self.request.user)
        if role not in (Employee.Role.ADMIN, Employee.Role.ACCOUNTING_STAFF):
            try:
                employee = self.request.user.employee
            except Employee.DoesNotExist:
                raise PermissionDenied("Your user account has no employee profile.")
            if liquidation.employee_id != employee.id:
                raise PermissionDenied("You can only upload documents to your own liquidation records.")
        if expense and expense.liquidation_id != liquidation.id:
            raise PermissionDenied("The expense must belong to the selected liquidation.")
        obj = serializer.save()
        AuditLog.objects.create(user=self.request.user, action="document.upload", model="SupportingDocument", object_id=str(obj.pk))
