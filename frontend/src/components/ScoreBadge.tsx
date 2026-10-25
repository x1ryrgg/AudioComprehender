import { Typography } from 'antd';
import { formatScore, scoreColor } from '../utils/format';

interface Props {
  value?: number | null;
  size?: 'default' | 'large';
}

// Оценка цветным значком: зелёный от 7, жёлтый от 4, ниже красный
export default function ScoreBadge({ value, size = 'default' }: Props) {
  if (value == null) return <Typography.Text type="secondary">—</Typography.Text>;
  const color = scoreColor(value);
  return (
    <span
      className={`score-badge${size === 'large' ? ' score-badge-large' : ''}`}
      style={{ color, borderColor: color, background: `${color}14` }}
    >
      {formatScore(value)}
    </span>
  );
}
