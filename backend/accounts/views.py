from rest_framework import status
from rest_framework import mixins, viewsets
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView
from django.contrib.auth import get_user_model
from liquidation.models import AuditLog, Employee
from .permissions import MustChangePasswordPermission, has_role
from .serializers import (
    ChangePasswordSerializer,
    LoginSerializer,
    ManagedUserSerializer,
    ProfileSerializer,
    user_payload,
)

User = get_user_model()

class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"
    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == 200:
            AuditLog.objects.create(user_id=response.data["user"]["id"], action="auth.login",
                                    model="User", object_id=str(response.data["user"]["id"]))
        return response

class LogoutView(APIView):
    password_change_allowed_methods = ("POST",)

    def post(self, request):
        refresh = request.data.get("refresh")
        if refresh:
            try:
                RefreshToken(refresh).blacklist()
            except TokenError:
                pass
        AuditLog.objects.create(user=request.user, action="auth.logout", model="User", object_id=str(request.user.id))
        return Response(status=status.HTTP_204_NO_CONTENT)

class MeView(APIView):
    password_change_allowed_methods = ("GET",)

    def get(self, request):
        return Response(user_payload(request.user))

    def patch(self, request):
        serializer = ProfileSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        AuditLog.objects.create(user=request.user, action="auth.profile_update", model="User",
                                object_id=str(request.user.id))
        return Response(user_payload(request.user))

class ChangePasswordView(APIView):
    password_change_allowed_methods = ("POST",)

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save()
        try:
            employee = request.user.employee
        except Employee.DoesNotExist:
            employee = None
        if employee and employee.must_change_password:
            employee.must_change_password = False
            employee.save(update_fields=["must_change_password", "updated_at"])
        AuditLog.objects.create(user=request.user, action="auth.password_change", model="User",
                                object_id=str(request.user.id))
        return Response({"detail":"Password updated."})

class UserManagementViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = ManagedUserSerializer
    permission_classes = [IsAuthenticated, has_role("admin"), MustChangePasswordPermission]
    http_method_names = ["get", "post", "put", "patch", "head", "options"]

    def get_queryset(self):
        return User.objects.select_related("employee__department").filter(
            employee__is_deleted=False
        ).order_by("username")

    def perform_create(self, serializer):
        user = serializer.save()
        AuditLog.objects.create(user=self.request.user, action="user.create", model="User",
                                object_id=str(user.pk))

    def perform_update(self, serializer):
        user = serializer.save()
        AuditLog.objects.create(user=self.request.user, action="user.update", model="User",
                                object_id=str(user.pk))
