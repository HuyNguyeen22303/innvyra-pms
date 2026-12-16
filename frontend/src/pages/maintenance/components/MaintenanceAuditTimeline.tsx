import React from 'react';
import { Tag, Timeline, Typography } from 'antd';
import dayjs from 'dayjs';
import type { CurrentUser } from '../../../types/auth.types.ts';
import type { OperationsAuditLogItem } from '../../../types/operations.types.ts';
import {
  formatAuditNote,
  getMaintenanceActionDisplay,
  getStaffDisplay,
} from '../../../utils/staffDirectory.ts';

const { Text, Title } = Typography;

export interface MaintenanceAuditTimelineProps {
  history?: OperationsAuditLogItem[];
  currentUser: CurrentUser | null;
  kind: 'ticket' | 'block';
}

export const MaintenanceAuditTimeline: React.FC<MaintenanceAuditTimelineProps> =
  React.memo(({ history, currentUser, kind }) => (
    <>
      <Title level={5} style={{ marginBottom: 16 }}>
        Dòng thời gian kiểm toán
      </Title>
      {history && history.length > 0 ? (
        <Timeline
          items={history.map((log) => {
            const actionMeta = getMaintenanceActionDisplay(log.action);
            const actor = getStaffDisplay(log.actorId, currentUser);
            const isSuccess =
              kind === 'ticket'
                ? log.toStatus === 'CLOSED' || log.action === 'TICKET_CLOSE'
                : log.toStatus === 'RELEASED' || log.action === 'BLOCK_RELEASE';
            const isCancel =
              kind === 'ticket'
                ? log.toStatus === 'CANCELLED' || log.action === 'TICKET_CANCEL'
                : log.toStatus === 'CANCELLED' || log.action === 'BLOCK_CANCEL';
            const timelineColor = isSuccess ? 'green' : isCancel ? 'red' : 'blue';

            return {
              color: timelineColor,
              children: (
                <div style={{ marginBottom: 8 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <Tag
                      color={actionMeta.color}
                      style={{ margin: 0, fontWeight: 600 }}
                    >
                      {actionMeta.label}
                    </Tag>
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      {dayjs(log.createdAt).format('DD/MM/YYYY HH:mm:ss')}
                    </Text>
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: '#595959',
                      marginTop: 6,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <span>Người thực hiện:</span>
                    <Text strong>{actor.fullName}</Text>
                    <Tag color={actor.color} style={{ fontSize: 11, margin: 0 }}>
                      {actor.roleTitle}
                    </Tag>
                  </div>
                  {log.notes && (
                    <div
                      style={{
                        marginTop: 6,
                        padding: '6px 10px',
                        background: '#fafafa',
                        borderRadius: 4,
                        fontSize: 12,
                      }}
                    >
                      💬 {formatAuditNote(log.notes)}
                    </div>
                  )}
                </div>
              ),
            };
          })}
        />
      ) : (
        <Text type="secondary">Chưa có lịch sử</Text>
      )}
    </>
  ));
