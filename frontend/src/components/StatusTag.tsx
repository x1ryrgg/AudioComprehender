import type { ReactNode } from 'react';
import { Tag } from 'antd';
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import type { CallStatus } from '../api/types';
import { STATUS_LABELS } from '../utils/labels';

const CONFIG: Record<CallStatus, { color: string; icon: ReactNode }> = {
  pending: { color: 'default', icon: <ClockCircleOutlined /> },
  processing: { color: 'processing', icon: <SyncOutlined spin /> },
  done: { color: 'success', icon: <CheckCircleOutlined /> },
  failed: { color: 'error', icon: <CloseCircleOutlined /> },
};

export default function StatusTag({ status }: { status: CallStatus }) {
  const { color, icon } = CONFIG[status] ?? CONFIG.pending;
  return (
    <Tag color={color} icon={icon}>
      {STATUS_LABELS[status] ?? status}
    </Tag>
  );
}
