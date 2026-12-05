from django.db.models import Count
from django.http import JsonResponse
from rest_framework.generics import CreateAPIView, RetrieveUpdateAPIView

from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.viewsets import ReadOnlyModelViewSet
from call_recognition.utils.permissions import IsSupervisor
from call_recognition.serializers.user import RegisterUserSerializer, UserSerializer, DepartmentSerializer

from call_recognition.models import User, Department


def check_health(request):
    return JsonResponse({"status": "GOOD"})


class RegisterUserView(CreateAPIView):
    """ Регистрация. """

    queryset = User.objects.all()
    serializer_class = RegisterUserSerializer
    permission_classes = [AllowAny]


class MeView(RetrieveUpdateAPIView):
    """GET /api/me/ — профиль текущего пользователя (с отделом), PATCH — изменить имя/фамилию/email."""

    serializer_class = UserSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "patch"]

    def get_object(self):
        return self.request.user


class DepartmentViewSet(ReadOnlyModelViewSet):
    """Список отделов: руководитель видит все, сотрудник только свой. Нужен для фильтров и выбора отдела при загрузке."""

    serializer_class = DepartmentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = Department.objects.filter(is_active=True).annotate(calls_count=Count("calls")).order_by("name")
        user = self.request.user
        return qs if user.is_supervisor else qs.filter(pk=user.department_id)




