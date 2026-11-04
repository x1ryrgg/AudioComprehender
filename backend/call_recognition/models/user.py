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
