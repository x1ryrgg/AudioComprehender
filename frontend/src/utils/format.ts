import dayjs from 'dayjs';
import { colors } from '../theme';

export function formatDuration(seconds?: number | null): string {
  if (seconds == null) return '—';
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

export function formatDateTime(iso?: string | null): string {
  return iso ? dayjs(iso).format('DD.MM.YYYY HH:mm') : '—';
}

export function formatScore(value?: number | null): string {
  return value == null ? '—' : value.toFixed(1);
}

export function formatPercent(share?: number | null): string {
  return share == null ? '—' : `${Math.round(share * 100)}%`;
}

// Оценки по шкале 0-10: зелёный от 7, жёлтый от 4, ниже красный
export function scoreColor(value?: number | null): string {
  if (value == null) return '#94A3B8';
  if (value >= 7) return colors.good;
  if (value >= 4) return colors.warn;
  return colors.bad;
}

// audio_file приходит абсолютным URL с адресом, по которому Django увидел запрос.
// Берём только путь, чтобы аудио работало и через dev-прокси Vite, и через nginx.
export function toRelativeUrl(url: string): string {
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.pathname + parsed.search;
  } catch {
    return url;
  }
}
