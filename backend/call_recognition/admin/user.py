from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from call_recognition.models import Department, User


@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ("name", "is_active", "users_count")
    list_filter = ("is_active",)
    search_fields = ("name",)

    @admin.display(description="Сотрудников")
    def users_count(self, obj):
        return obj.users.count()


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (("Роль и отдел", {"fields": ("role", "department")}),)
    add_fieldsets = UserAdmin.add_fieldsets + (
        ("Роль и отдел", {"fields": ("first_name", "last_name", "role", "department")}),
    )
    list_display = ("username", "first_name", "last_name", "role", "department", "is_active")
    list_filter = UserAdmin.list_filter + ("role", "department")