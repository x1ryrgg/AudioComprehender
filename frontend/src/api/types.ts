// Типы соответствуют OpenAPI-схеме backend (/api/v1/schema/)

export type Role = 'consultant' | 'supervisor';
export type CallStatus = 'pending' | 'processing' | 'done' | 'failed';

export interface User {
  id: number;
  username: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  role: Role;
}

export interface UserBrief {
  id: number;
  name: string;
}

export interface Consultant {
  id: number;
  name: string;
  calls_count: number;
}

export interface TokenPair {
  access: string;
  refresh: string;
}

export interface RegisterPayload {
  username: string;
  password: string;
  confirm_password: string;
  email?: string;
  first_name?: string;
  last_name?: string;
}

export interface CallListItem {
  id: number;
  original_filename: string;
  consultant: UserBrief;
  called_at: string;
  duration: number | null;
  status: CallStatus;
  error: string;
  created_at: string;
  processed_at: string | null;
  final_score: number | null;
  text_score: number | null;
  emotion_score: number | null;
  flags: string[] | null;
  analyzer_version: string | null;
}

export interface TextAnalysis {
  tone?: string;
  justification?: string;
  overall_score?: number;
  answer_quality?: number;
  needs_identification?: number;
  empathy_and_politeness?: number;
  next_steps_and_closing?: number;
  greeting_and_introduction?: number;
  facts_to_verify?: string[];
  risky_statements?: string[];
  unanswered_questions?: string[];
}

export interface EmotionPoint {
  start: number;
  end: number;
  text: string;
  emotion: string;
  confidence: number;
}

export interface EmotionAnalysis {
  score?: number;
  negative_share?: number;
  distribution?: Record<string, number>;
  timeline?: EmotionPoint[];
}

export interface Evaluation {
  final_score: number | null;
  text_score: number | null;
  emotion_score: number | null;
  negative_share: number | null;
  flags?: string[];
  text_analysis?: TextAnalysis;
  emotion_analysis?: EmotionAnalysis;
  analyzer_version?: string;
}

export interface TranscriptSegment {
  start: number;
  end: number;
  role: 'manager' | 'client';
  text: string;
}

export interface CallDetail {
  id: number;
  // null, если запись удалена по сроку хранения
  audio_file: string | null;
  original_filename: string;
  consultant: UserBrief;
  called_at: string;
  duration: number | null;
  status: CallStatus;
  error: string;
  created_at: string;
  processed_at: string | null;
  // пока звонок не обработан, этих блоков в ответе нет
  evaluation?: Evaluation;
  transcript?: { segments: TranscriptSegment[] };
}

export type CallFilters = {
  status?: string;
  consultant?: number;
  date_from?: string;
  date_to?: string;
  analyzer_version?: string;
};

export interface Stats {
  overall: {
    calls: number;
    avg_score: number | null;
    avg_text_score: number | null;
    avg_emotion_score: number | null;
    avg_negative_share: number | null;
  };
  criteria: { key: string; label: string; avg: number | null }[];
  by_day: { day: string; calls: number; avg_score: number | null }[];
  by_consultant: {
    consultant_id: number;
    name: string;
    calls: number;
    avg_score: number | null;
    criteria: Record<string, number | null>;
  }[];
  flag_types: { type: string; count: number }[];
  analyzer_versions: { version: string; calls: number }[];
}
