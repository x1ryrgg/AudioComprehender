import { useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  App as AntApp,
  Button,
  Card,
  Col,
  Descriptions,
  Empty,
  Popconfirm,
  Result,
  Row,
  Space,
  Spin,
  Tag,
  Typography,
} from 'antd';
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  QuestionCircleOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useCall, useDeleteCall, useRetryCall } from '../api/hooks';
import { useAuth } from '../auth/AuthContext';
import CriteriaList from '../components/CriteriaList';
import EmotionStrip from '../components/EmotionStrip';
import ScoreBadge from '../components/ScoreBadge';
import StatusTag from '../components/StatusTag';
import TranscriptView from '../components/TranscriptView';
import { formatDateTime, formatDuration, formatPercent, toRelativeUrl } from '../utils/format';
import { getErrorMessage } from '../utils/errors';

const { Title, Text, Paragraph } = Typography;

function ScoreCard({ title, value, hint }: { title: string; value?: number | null; hint?: string }) {
  return (
    <Card>
      <Text type="secondary">{title}</Text>
      <div style={{ margin: '8px 0' }}>
        <ScoreBadge value={value} size="large" />
      </div>
      <Text type="secondary">{hint ?? ' '}</Text>
    </Card>
  );
}

interface IssueSectionProps {
  icon: ReactNode;
  title: string;
  items?: string[];
  tone: 'danger' | 'warning' | 'info';
  emptyText: string;
}

function IssueSection({ icon, title, items, tone, emptyText }: IssueSectionProps) {
  return (
    <div style={{ marginBottom: 16 }}>
      <Text strong>
        {icon} {title}
      </Text>
      {items && items.length > 0 ? (
        <ul className={`issue-list issue-${tone}`}>
          {items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      ) : (
        <div style={{ marginTop: 6 }}>
          <Tag color="success">{emptyText}</Tag>
        </div>
      )}
    </div>
  );
}

export default function CallDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isSupervisor } = useAuth();
  const { message } = AntApp.useApp();

  const { data: call, isLoading, error } = useCall(id);
  const retry = useRetryCall();
  const remove = useDeleteCall();

  const audioRef = useRef<HTMLAudioElement>(null);
  const [currentTime, setCurrentTime] = useState<number | null>(null);

  if (isLoading) {
    return (
      <div className="fullscreen-center">
        <Spin size="large" />
      </div>
    );
  }

  if (error || !call) {
    return (
      <Result
        status="404"
        title="Звонок не найден"
        subTitle="Возможно, он удалён или у вас нет к нему доступа."
        extra={
          <Button type="primary" onClick={() => navigate('/calls')}>
            К списку звонков
          </Button>
        }
      />
    );
  }

  const evaluation = call.evaluation;
  const text = evaluation?.text_analysis;
  const emotion = evaluation?.emotion_analysis;
  const segments = call.transcript?.segments ?? [];
  const timeline = emotion?.timeline ?? [];
  const duration = call.duration ?? segments[segments.length - 1]?.end ?? 0;
  const isDone = call.status === 'done' && Boolean(evaluation);
  const isActive = call.status === 'pending' || call.status === 'processing';
  const flagTypes = (evaluation?.flags ?? []).map((flag) => flag.split(':')[0].trim());

  const seek = (seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = seconds;
    setCurrentTime(seconds);
    void audio.play().catch(() => undefined);
  };

  const handleRetry = () =>
    retry.mutate(call.id, {
      onSuccess: () => message.success('Звонок поставлен на повторную обработку'),
      onError: (e) => message.error(getErrorMessage(e, 'Не удалось перезапустить обработку')),
    });

  const handleDelete = () =>
    remove.mutate(call.id, {
      onSuccess: () => {
        message.success('Звонок удалён');
        navigate('/calls');
      },
      onError: (e) => message.error(getErrorMessage(e, 'Не удалось удалить звонок')),
    });

  const infoCard = (
    <Card title="Информация о звонке">
      <Descriptions column={1} size="small">
        <Descriptions.Item label="Консультант">{call.consultant?.name ?? '—'}</Descriptions.Item>
        <Descriptions.Item label="Дата звонка">{formatDateTime(call.called_at)}</Descriptions.Item>
        <Descriptions.Item label="Длительность">{formatDuration(call.duration)}</Descriptions.Item>
        <Descriptions.Item label="Загружен">{formatDateTime(call.created_at)}</Descriptions.Item>
        <Descriptions.Item label="Обработан">{formatDateTime(call.processed_at)}</Descriptions.Item>
        <Descriptions.Item label="Версия анализатора">
          {evaluation?.analyzer_version ? <Tag>{evaluation.analyzer_version}</Tag> : '—'}
        </Descriptions.Item>
      </Descriptions>
    </Card>
  );

  return (
    <div>
      <div className="page-header">
        <Space size="middle" wrap>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/calls')}>
            Назад
          </Button>
          <Title level={3} style={{ margin: 0 }}>
            {call.original_filename || `Звонок #${call.id}`}
          </Title>
          <StatusTag status={call.status} />
        </Space>
        <Space>
          {(call.status === 'done' || call.status === 'failed') && (
            <Popconfirm title="Запустить обработку заново?" okText="Да" cancelText="Нет" onConfirm={handleRetry}>
              <Button icon={<ReloadOutlined />} loading={retry.isPending}>
                Пересчитать
              </Button>
            </Popconfirm>
          )}
          {isSupervisor && (
            <Popconfirm
              title="Удалить звонок?"
              description="Запись и результаты анализа будут удалены."
              okText="Удалить"
              okButtonProps={{ danger: true }}
              cancelText="Отмена"
              onConfirm={handleDelete}
            >
              <Button danger icon={<DeleteOutlined />} loading={remove.isPending}>
                Удалить
              </Button>
            </Popconfirm>
          )}
        </Space>
      </div>

      {isActive && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={call.status === 'pending' ? 'Звонок в очереди на обработку' : 'Звонок обрабатывается'}
          description="Распознавание и анализ занимают несколько минут. Страница обновится автоматически."
        />
      )}

      {call.status === 'failed' && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message="Не удалось обработать звонок"
          description={<pre className="error-text">{call.error || 'Причина не указана'}</pre>}
        />
      )}

      {isDone && evaluation && (
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={12} xl={6}>
            <ScoreCard title="Итоговая оценка" value={evaluation.final_score} hint="из 10" />
          </Col>
          <Col xs={12} xl={6}>
            <ScoreCard title="Анализ текста (LLM)" value={evaluation.text_score} hint={text?.tone} />
          </Col>
          <Col xs={12} xl={6}>
            <ScoreCard
              title="Тон голоса"
              value={evaluation.emotion_score}
              hint={`негатив: ${formatPercent(evaluation.negative_share)}`}
            />
          </Col>
          <Col xs={12} xl={6}>
            <Card>
              <Text type="secondary">Флаги</Text>
              <div style={{ margin: '8px 0', minHeight: 44 }}>
                {flagTypes.length === 0 ? (
                  <Tag color="success">Нет замечаний</Tag>
                ) : (
                  <Space size={[4, 4]} wrap>
                    {flagTypes.map((type, index) => (
                      <Tag key={index} color="warning">
                        {type}
                      </Tag>
                    ))}
                  </Space>
                )}
              </div>
            </Card>
          </Col>
        </Row>
      )}

      <Row gutter={[16, 16]}>
        {isDone && (
          <Col xs={24} xl={14}>
            <Space direction="vertical" size={16} style={{ display: 'flex' }}>
              <div className="sticky-card">
                <Card title="Запись">
                  {call.audio_file ? (
                    <audio
                      ref={audioRef}
                      controls
                      preload="metadata"
                      src={toRelativeUrl(call.audio_file)}
                      style={{ width: '100%' }}
                      onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
                      onEnded={() => setCurrentTime(null)}
                    />
                  ) : (
                    <Alert
                      type="info"
                      showIcon
                      message="Аудиозапись удалена по сроку хранения"
                      description="Транскрипт с замаскированными персональными данными и оценки сохранены."
                    />
                  )}
                  <div style={{ marginTop: 12 }}>
                    <Text type="secondary">Тон голоса консультанта по ходу разговора</Text>
                    <EmotionStrip timeline={timeline} duration={duration} onSeek={seek} />
                  </div>
                </Card>
              </div>

              <Card
                title={
                  <Space>
                    Транскрипт
                    <Tag icon={<SafetyCertificateOutlined />} color="blue">
                      Персональные данные скрыты
                    </Tag>
                  </Space>
                }
              >
                {segments.length > 0 ? (
                  <TranscriptView segments={segments} timeline={timeline} currentTime={currentTime} onSeek={seek} />
                ) : (
                  <Empty description="Транскрипт недоступен" />
                )}
              </Card>
            </Space>
          </Col>
        )}

        <Col xs={24} xl={isDone ? 10 : 24}>
          <Space direction="vertical" size={16} style={{ display: 'flex' }}>
            {isDone && text && (
              <Card title="Оценка по критериям">
                <CriteriaList analysis={text} />
                {text.justification && (
                  <Paragraph type="secondary" style={{ marginTop: 16, marginBottom: 0 }}>
                    {text.justification}
                  </Paragraph>
                )}
              </Card>
            )}

            {isDone && text && (
              <Card title="На что обратить внимание">
                <IssueSection
                  icon={<WarningOutlined style={{ color: '#DC2626' }} />}
                  title="Рискованные формулировки"
                  items={text.risky_statements}
                  tone="danger"
                  emptyText="Не обнаружено"
                />
                <IssueSection
                  icon={<QuestionCircleOutlined style={{ color: '#D97706' }} />}
                  title="Вопросы без ответа"
                  items={text.unanswered_questions}
                  tone="warning"
                  emptyText="Все вопросы получили ответ"
                />
                <IssueSection
                  icon={<SafetyCertificateOutlined style={{ color: '#2563EB' }} />}
                  title="Факты для проверки"
                  items={text.facts_to_verify}
                  tone="info"
                  emptyText="Нет фактов для проверки"
                />
              </Card>
            )}

            {infoCard}
          </Space>
        </Col>
      </Row>
    </div>
  );
}
