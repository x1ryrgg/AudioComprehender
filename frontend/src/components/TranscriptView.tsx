import { Tag } from 'antd';
import type { EmotionPoint, TranscriptSegment } from '../api/types';
import { formatDuration } from '../utils/format';
import { emotionInfo } from '../utils/labels';

interface Props {
  segments: TranscriptSegment[];
  timeline?: EmotionPoint[];
  currentTime: number | null;
  onSeek: (seconds: number) => void;
}

// Транскрипт в виде диалога: консультант справа, абитуриент слева; клик по реплике перематывает аудио
export default function TranscriptView({ segments, timeline = [], currentTime, onSeek }: Props) {
  return (
    <div className="transcript">
      {segments.map((segment, index) => {
        const isManager = segment.role === 'manager';
        const active = currentTime != null && currentTime >= segment.start && currentTime < segment.end;
        // тон голоса считается только для реплик консультанта
        const emotion = isManager ? timeline.find((point) => Math.abs(point.start - segment.start) < 0.15) : undefined;
        const info = emotion ? emotionInfo(emotion.emotion) : undefined;

        return (
          <div key={index} className={`msg ${isManager ? 'msg-manager' : 'msg-client'}`}>
            <div
              className={`msg-bubble${active ? ' msg-active' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => onSeek(segment.start)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') onSeek(segment.start);
              }}
            >
              <div className="msg-meta">
                <span>{isManager ? 'Консультант' : 'Абитуриент'}</span>
                <span>{formatDuration(segment.start)}</span>
                {info && (
                  <Tag color={info.color} style={{ color: '#0F172A', marginInlineEnd: 0 }}>
                    {info.label}
                  </Tag>
                )}
              </div>
              <div className="msg-text">{segment.text}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
