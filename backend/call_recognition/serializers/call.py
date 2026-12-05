import os

from rest_framework import serializers
from rest_framework.exceptions import ValidationError

from call_recognition.models.call import Call, Transcript, Evaluation
from call_recognition.models.user import User, Department
from call_recognition.utils.constants import ALLOWED_EXTENSIONS, MAX_SIZE_MB
from call_recognition.serializers.user import DepartmentBriefSerializer


def _departments():
    return Department.objects.filter(is_active=True)


class UserBriefSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="display_name", read_only=True)

    class Meta:
        model = User
        fields = ["id", "name"]


class CallCreateSerializer(serializers.ModelSerializer):
    department = serializers.PrimaryKeyRelatedField(queryset=_departments(), required=False)

    class Meta:
        model = Call
        fields = ["id", "audio_file", "department", "called_at", "status"]
        read_only_fields = ["id", "status"]

    def validate_audio_file(self, f):
        ext = os.path.splitext(f.name)[1].lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise serializers.ValidationError(
                f"Неподдерживаемый формат. Разрешены: {', '.join(sorted(ALLOWED_EXTENSIONS))}"
            )
        if f.size > MAX_SIZE_MB * 1024 * 1024:
            raise serializers.ValidationError(f"Файл больше {MAX_SIZE_MB} МБ")
        return f

    def validate(self, attrs):
        user = self.context["request"].user
        department = attrs.get("department")
        if user.is_supervisor:
            if department is None:
                raise serializers.ValidationError({"department": "Укажите отдел"})
        else:
            # сотрудник загружает звонки только своего отдела
            if user.department_id is None:
                raise serializers.ValidationError({"department": "Вам не назначен отдел. Обратитесь к руководителю"})
            if department is not None and department.pk != user.department_id:
                raise serializers.ValidationError({"department": "Можно загружать звонки только своего отдела"})
            attrs["department"] = user.department
        return attrs

    def create(self, validated_data):
        validated_data["original_filename"] = validated_data["audio_file"].name
        return super().create(validated_data)


class CallUpdateSerializer(serializers.ModelSerializer):
    """PATCH: менять можно только консультанта и дату звонка (статус, ошибку и т.п. нельзя)."""

    department = serializers.PrimaryKeyRelatedField(queryset=_departments(), required=False)

    class Meta:
        model = Call
        fields = ["department", "called_at"]


class CallListSerializer(serializers.ModelSerializer):
    department = UserBriefSerializer(read_only=True)
    final_score = serializers.FloatField(source="evaluation.final_score", read_only=True, allow_null=True)
    text_score = serializers.FloatField(source="evaluation.text_score", read_only=True, allow_null=True)
    emotion_score = serializers.FloatField(source="evaluation.emotion_score", read_only=True, allow_null=True)
    flags = serializers.JSONField(source="evaluation.flags", read_only=True, allow_null=True)
    analyzer_version = serializers.CharField(
        source="evaluation.analyzer_version", read_only=True, allow_null=True
    )

    class Meta:
        model = Call
        fields = [
            "id", "original_filename", "department", "called_at", "duration",
            "status", "error", "created_at", "processed_at",
            "final_score", "text_score", "emotion_score", "flags", "analyzer_version",
        ]


class EvaluationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Evaluation
        fields = [
            "final_score", "text_score", "emotion_score", "negative_share",
            "flags", "text_analysis", "emotion_analysis", "analyzer_version",
        ]


class TranscriptSerializer(serializers.ModelSerializer):
    class Meta:
        model = Transcript
        fields = ["segments"]


class CallDetailSerializer(serializers.ModelSerializer):
    department = DepartmentBriefSerializer(read_only=True)
    # Пока звонок не обработан, этих блоков в ответе просто не будет
    evaluation = EvaluationSerializer(read_only=True)
    transcript = TranscriptSerializer(read_only=True)

    class Meta:
        model = Call
        fields = [
            "id", "audio_file", "original_filename", "department", "called_at",
            "duration", "status", "error", "created_at", "processed_at",
            "evaluation", "transcript",
        ]


