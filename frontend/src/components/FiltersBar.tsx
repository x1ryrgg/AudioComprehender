import { DatePicker, Select, Space } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useAuth } from '../auth/AuthContext';
import { useDepartments } from '../api/hooks';
import type { CallFilters } from '../api/types';
import { STATUS_LABELS } from '../utils/labels';

const { RangePicker } = DatePicker;

interface Props {
  value: CallFilters;
  onChange: (next: CallFilters) => void;
  showStatus?: boolean;
  versions?: string[];
}

// Общая панель фильтров для аналитики и списка звонков
export default function FiltersBar({ value, onChange, showStatus = false, versions = [] }: Props) {
  const { isSupervisor } = useAuth();
  const { data: departments, isLoading } = useDepartments(isSupervisor);

  const range: [Dayjs, Dayjs] | null =
    value.date_from && value.date_to ? [dayjs(value.date_from), dayjs(value.date_to)] : null;

  return (
    <Space wrap size={[12, 12]}>
      <RangePicker
        value={range}
        format="DD.MM.YYYY"
        onChange={(dates) =>
          onChange({
            ...value,
            date_from: dates?.[0]?.format('YYYY-MM-DD'),
            date_to: dates?.[1]?.format('YYYY-MM-DD'),
          })
        }
      />

      {isSupervisor && (
        <Select
          allowClear
          placeholder="Все отделы"
          style={{ width: 280 }}
          loading={isLoading}
          value={value.department}
          options={(departments ?? []).map((d) => ({ value: d.id, label: `${d.name} (${d.calls_count})` }))}
          onChange={(department) => onChange({ ...value, department })}
        />
      )}

      {showStatus && (
        <Select
          allowClear
          placeholder="Статус"
          style={{ width: 170 }}
          value={value.status}
          options={Object.entries(STATUS_LABELS).map(([key, label]) => ({ value: key, label }))}
          onChange={(status) => onChange({ ...value, status })}
        />
      )}

      {versions.length > 0 && (
        <Select
          allowClear
          placeholder="Версия анализатора"
          style={{ width: 200 }}
          value={value.analyzer_version}
          options={versions.map((version) => ({ value: version, label: version }))}
          onChange={(analyzer_version) => onChange({ ...value, analyzer_version })}
        />
      )}
    </Space>
  );
}
