import { Progress, Typography } from 'antd';
import type { TextAnalysis } from '../api/types';
import { scoreColor } from '../utils/format';
import { CRITERIA, CRITERION_MAX } from '../utils/labels';

// Оценки по пяти критериям (шкала 1-5) в виде полосок
export default function CriteriaList({ analysis }: { analysis: TextAnalysis }) {
  return (
    <div>
      {CRITERIA.map(({ key, label }) => {
        const value = analysis[key];
        return (
          <div key={key} style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography.Text>{label}</Typography.Text>
              <Typography.Text strong>{value == null ? '—' : `${value} / ${CRITERION_MAX}`}</Typography.Text>
            </div>
            <Progress
              percent={value == null ? 0 : (value / CRITERION_MAX) * 100}
              showInfo={false}
              size="small"
              strokeColor={scoreColor((value ?? 0) * 2)}
            />
          </div>
        );
      })}
    </div>
  );
}
