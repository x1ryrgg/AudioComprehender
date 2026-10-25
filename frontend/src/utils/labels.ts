import type { CallStatus } from '../api/types';

export const STATUS_LABELS: Record<CallStatus, string> = {
  pending: 'В очереди',
  processing: 'Обрабатывается',
  done: 'Готов',
  failed: 'Ошибка',
};

// Критерии текстового анализа (шкала 1-5)
export const CRITERIA = [
  { key: 'greeting_and_introduction', label: 'Приветствие и представление', short: 'Приветствие' },
  { key: 'needs_identification', label: 'Выяснение потребности', short: 'Потребность' },
  { key: 'answer_quality', label: 'Качество ответа', short: 'Ответ' },
  { key: 'empathy_and_politeness', label: 'Вежливость и эмпатия', short: 'Вежливость' },
  { key: 'next_steps_and_closing', label: 'Следующие шаги и завершение', short: 'Завершение' },
] as const;

export const CRITERION_MAX = 5;

export const EMOTIONS: Record<string, { label: string; color: string }> = {
  neutral: { label: 'Нейтральный', color: '#93C5FD' },
  positive: { label: 'Позитивный', color: '#4ADE80' },
  angry: { label: 'Раздражение', color: '#F87171' },
  sad: { label: 'Грусть', color: '#A5B4FC' },
  other: { label: 'Другое', color: '#CBD5E1' },
};

export function emotionInfo(emotion: string): { label: string; color: string } {
  return EMOTIONS[emotion] ?? { label: emotion, color: '#CBD5E1' };
}
