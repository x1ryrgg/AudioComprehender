from django.contrib.auth.models import AbstractUser, UserManager
from django.db import models


class CustomUserManager(UserManager):
    def create_superuser(self, username, email=None, password=None, **extra_fields):
        extra_fields.setdefault("role", "supervisor")

        return super().create_superuser(
            username,
            email=email,
            password=password,
            **extra_fields,
        )

class User(AbstractUser):
    class UserRole(models.TextChoices):
        CONSULTANT = "consultant", "консультант"
        SUPERVISOR = "supervisor", "Руководитель"

    role = models.CharField(
        max_length=20, choices=UserRole.choices, default=UserRole.CONSULTANT, db_index=True
    )

    department = models.ForeignKey(
        "Department",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="users",
        verbose_name="Отдел",
    )

    objects = CustomUserManager()

    class Meta:
        verbose_name = "User"
        verbose_name_plural = "Users"

    @property
    def is_supervisor(self) -> bool:
        """Руководитель и суперпользователь видят и обслуживают все звонки."""
        return self.is_superuser or self.role == self.UserRole.SUPERVISOR

    @property
    def display_name(self) -> str:
        return self.get_full_name() or self.username

    def deactivate_user(self):
        self.is_active = False
        self.save()

    def __str__(self):
        return self.display_name


class Department(models.Model):
    """Отдел, чьи звонки анализируются: приём в 3 корпусе, в 5 корпусе, финансовые вопросы, военное дело и т. д.

    Звонок привязывается к отделу, а не к конкретному сотруднику: так видно, где качество консультаций ниже,
    и не нужно хранить, кто именно из сотрудников вёл разговор.
    """

    name = models.CharField("Название", max_length=150, unique=True)
    is_active = models.BooleanField("Активен", default=True, help_text="Неактивные отделы скрыты при загрузке звонков")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "Отдел"
        verbose_name_plural = "Отделы"

    def __str__(self):
        return self.name
