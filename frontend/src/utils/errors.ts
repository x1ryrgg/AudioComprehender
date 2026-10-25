import axios from 'axios';

const FIELD_LABELS: Record<string, string> = {
  username: 'Логин',
  password: 'Пароль',
  confirm_password: 'Подтверждение пароля',
  email: 'Email',
  first_name: 'Имя',
  last_name: 'Фамилия',
  audio_file: 'Файл',
  consultant: 'Консультант',
  called_at: 'Дата звонка',
};

// Достаёт понятное сообщение из ответа DRF ({"detail": "..."} или {"поле": ["ошибка"]})
export function getErrorMessage(error: unknown, fallback = 'Что-то пошло не так'): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return 'Нет связи с сервером';
    const data = error.response.data as unknown;
    if (typeof data === 'string') return data.length < 200 ? data : fallback;
    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>;
      if (record.detail) return String(record.detail);
      const parts = Object.entries(record).map(([field, messages]) => {
        const text = Array.isArray(messages) ? messages.join(' ') : String(messages);
        const label = FIELD_LABELS[field];
        return label ? `${label}: ${text}` : text;
      });
      if (parts.length) return parts.join('; ');
    }
  }
  return fallback;
}
