from django.contrib import admin

from call_recognition.models import Call, Evaluation, Transcript


@admin.register(Call)
class CallAdmin(admin.ModelAdmin):
    list_display = ("id", "original_filename", "department", "status", "called_at")
    list_filter = ("status", "department")
    search_fields = ("original_filename", "department__name")


@admin.register(Evaluation)
class EvaluationAdmin(admin.ModelAdmin):
    list_display = ("call", "final_score", "text_score", "emotion_score")


admin.site.register(Transcript)