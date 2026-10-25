import { Space, Tag, Tooltip, Typography } from 'antd';
import type { EmotionPoint } from '../api/types';
import { formatDuration } from '../utils/format';
import { emotionInfo } from '../utils/labels';

interface Props {
  timeline: EmotionPoint[];
  duration: number;
  onSeek: (seconds: number) => void;
}

// Лента тона голоса консультанта по ходу разговора; клик по участку перематывает аудио
export default function EmotionStrip({ timeline, duration, onSeek }: Props) {
  if (!timeline.length || !duration) {
    return <Typography.Text type="secondary">Данных о тоне голоса нет</Typography.Text>;
  }

  const used = Array.from(new Set(timeline.map((point) => point.emotion)));

  return (
    <div>
      <div className="emotion-strip">
        {timeline.map((point, index) => {
          const info = emotionInfo(point.emotion);
          return (
            <Tooltip
              key={index}
              title={
                <div>
                  <b>{info.label}</b> ({Math.round(point.confidence * 100)}%)
                  <br />
                  {point.text}
                </div>
              }
            >
              <div
                className="emotion-block"
                style={{
                  left: `${(point.start / duration) * 100}%`,
                  width: `${Math.max(((point.end - point.start) / duration) * 100, 0.8)}%`,
                  background: info.color,
                }}
                onClick={() => onSeek(point.start)}
              />
            </Tooltip>
          );
        })}
      </div>
      <div className="emotion-axis">
        <span>0:00</span>
        <span>{formatDuration(duration)}</span>
      </div>
      <Space wrap size={[4, 4]}>
        {used.map((emotion) => (
          <Tag key={emotion} color={emotionInfo(emotion).color} style={{ color: '#0F172A' }}>
            {emotionInfo(emotion).label}
          </Tag>
        ))}
      </Space>
    </div>
  );
}
