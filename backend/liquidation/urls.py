from rest_framework.routers import DefaultRouter
from django.urls import path, include
from .views import DepartmentViewSet, ExpenseCategoryViewSet, CashAdvanceViewSet, LiquidationViewSet, DocumentViewSet
router = DefaultRouter()
router.register("departments", DepartmentViewSet)
router.register("expense-categories", ExpenseCategoryViewSet)
router.register("cash-advances", CashAdvanceViewSet, basename="cash-advance")
router.register("liquidations", LiquidationViewSet, basename="liquidation")
router.register("documents", DocumentViewSet)
urlpatterns = [path("", include(router.urls))]
