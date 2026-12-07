from django.contrib.auth import get_user_model, password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from liquidation.models import Department, Employee

User = get_user_model()
TEMPORARY_PASSWORD = "MAP2022"

def user_payload(user):
    try:
        emp = user.employee
    except Employee.DoesNotExist:
        emp = None
    role = emp.role if emp else ("admin" if user.is_superuser else "employee")
    return {
        "id": user.id, "username": user.username,
        "full_name": (user.get_full_name() or user.username),
        "first_name": user.first_name, "last_name": user.last_name,
        "email": user.email, "role": role,
        "designation": emp.designation if emp else ("System Administrator" if user.is_superuser else ""),
        "department": emp.department.name if emp else "",
        "employee_id": emp.employee_id if emp else None,
        "must_change_password": emp.must_change_password if emp else False,
    }

class LoginSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = user_payload(self.user)
        return data

class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)
    def validate_old_password(self, value):
        user = self.context["request"].user
        if not user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value
    def validate_new_password(self, value):
        password_validation.validate_password(value, self.context["request"].user)
        return value

class ProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["first_name", "last_name", "email"]

class ManagedUserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False, allow_blank=False, trim_whitespace=False)
    employee_id = serializers.CharField(required=False)
    designation = serializers.CharField(required=False)
    department = serializers.PrimaryKeyRelatedField(
        queryset=Department.objects.filter(is_deleted=False),
        required=False,
    )
    department_name = serializers.CharField(source="employee.department.name", read_only=True)
    role = serializers.ChoiceField(choices=Employee.Role.choices, required=False)

    class Meta:
        model = User
        fields = [
            "id", "username", "email", "first_name", "last_name", "is_active",
            "password", "employee_id", "designation", "department", "department_name", "role",
        ]
        read_only_fields = ["id", "department_name"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        employee = instance.employee
        data.update({
            "employee_id": employee.employee_id,
            "designation": employee.designation,
            "department": employee.department_id,
            "department_name": employee.department.name,
            "role": employee.role,
        })
        return data

    def validate(self, attrs):
        instance = self.instance
        employee = instance.employee if instance else None
        required_fields = ("employee_id", "designation", "department", "role")
        if instance is None:
            missing = [field for field in required_fields if field not in attrs]
            if missing:
                raise serializers.ValidationError({
                    field: "This field is required." for field in missing
                })

        employee_id = attrs.get("employee_id")
        if employee_id:
            existing = Employee.objects.filter(employee_id=employee_id)
            if employee:
                existing = existing.exclude(pk=employee.pk)
            if existing.exists():
                raise serializers.ValidationError({"employee_id": "This employee ID is already in use."})

        password = attrs.get("password")
        if password and instance is not None:
            candidate = instance or User(username=attrs.get("username", ""))
            candidate.first_name = attrs.get("first_name", candidate.first_name)
            candidate.last_name = attrs.get("last_name", candidate.last_name)
            try:
                password_validation.validate_password(password, candidate)
            except DjangoValidationError as exc:
                raise serializers.ValidationError({"password": exc.messages}) from exc

        request = self.context.get("request")
        if instance:
            loses_admin_access = (
                attrs.get("role", employee.role) != Employee.Role.ADMIN
                or not attrs.get("is_active", instance.is_active)
            )
            if request and request.user.pk == instance.pk and loses_admin_access:
                raise serializers.ValidationError({
                    "role": "You cannot remove your own active administrator access."
                })
            if employee.role == Employee.Role.ADMIN and loses_admin_access:
                active_admins = Employee.objects.filter(
                    role=Employee.Role.ADMIN,
                    is_deleted=False,
                    user__is_active=True,
                ).exclude(pk=employee.pk).count()
                if not active_admins:
                    raise serializers.ValidationError({
                        "role": "The last active administrator account cannot be deactivated or demoted."
                    })
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        validated_data.pop("password", None)
        employee_id = validated_data.pop("employee_id")
        designation = validated_data.pop("designation")
        department = validated_data.pop("department")
        role = validated_data.pop("role")
        user = User.objects.create_user(password=TEMPORARY_PASSWORD, **validated_data)
        Employee.objects.create(
            user=user,
            employee_id=employee_id,
            designation=designation,
            department=department,
            role=role,
            must_change_password=True,
            created_by=self.context["request"].user,
        )
        return user

    @transaction.atomic
    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        employee_fields = {
            field: validated_data.pop(field)
            for field in ("employee_id", "designation", "department", "role")
            if field in validated_data
        }
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if password:
            instance.set_password(password)
        instance.save()

        employee = instance.employee
        for field, value in employee_fields.items():
            setattr(employee, field, value)
        if employee_fields:
            employee.updated_by = self.context["request"].user
            employee.save()
        return instance
