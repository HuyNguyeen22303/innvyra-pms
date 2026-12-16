import React from 'react';
import { Card, Col, Row, Typography } from 'antd';
import type { ReservationKpiStats } from '../hooks/useReservationsList.ts';

const { Text } = Typography;

const KPI_BODY_STYLE: React.CSSProperties = {
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
};

interface KpiCardItem {
  label: string;
  value: number;
  background: string;
  borderColor?: string;
  labelColor?: string;
  valueColor: string;
}

export const ReservationKpiCards: React.FC<{ stats: ReservationKpiStats }> =
  React.memo(({ stats }) => {
    const cards: KpiCardItem[] = [
      {
        label: 'Tổng số đơn',
        value: stats.total,
        background: '#fafafa',
        valueColor: '#1f1f1f',
      },
      {
        label: 'Đã xác nhận',
        value: stats.confirmed,
        background: '#e6f4ff',
        borderColor: '#91caff',
        labelColor: '#0958d9',
        valueColor: '#0958d9',
      },
      {
        label: 'Đang lưu trú',
        value: stats.inHouse,
        background: '#f6ffed',
        borderColor: '#b7eb8f',
        labelColor: '#389e0d',
        valueColor: '#389e0d',
      },
      {
        label: 'Đã trả phòng',
        value: stats.checkedOut,
        background: '#f9f0ff',
        borderColor: '#d3adf7',
        labelColor: '#531dab',
        valueColor: '#531dab',
      },
      {
        label: 'Đã hủy',
        value: stats.cancelled,
        background: '#fff1f0',
        borderColor: '#ffa39e',
        labelColor: '#cf1322',
        valueColor: '#cf1322',
      },
      {
        label: 'Không đến (No-show)',
        value: stats.noShow,
        background: '#fff7e6',
        borderColor: '#ffd591',
        labelColor: '#d46b08',
        valueColor: '#d46b08',
      },
    ];

    return (
      <Row
        gutter={[16, 16]}
        className="pms-kpi-row pms-kpi-row--counts"
        style={{ marginBottom: 16 }}
      >
        {cards.map((card) => (
          <Col xs={12} sm={8} md={6} lg={4} key={card.label}>
            <Card
              size="small"
              variant="outlined"
              className="pms-kpi-card"
              style={{
                height: '100%',
                borderRadius: 8,
                background: card.background,
                ...(card.borderColor ? { borderColor: card.borderColor } : {}),
              }}
              styles={{ body: KPI_BODY_STYLE }}
            >
              <Text
                type={card.labelColor ? undefined : 'secondary'}
                style={{
                  fontSize: 12,
                  ...(card.labelColor ? { color: card.labelColor } : {}),
                }}
              >
                {card.label}
              </Text>
              <div
                style={{
                  fontSize: 20,
                  fontWeight: 700,
                  color: card.valueColor,
                  marginTop: 4,
                }}
              >
                {card.value}
              </div>
            </Card>
          </Col>
        ))}
      </Row>
    );
  });
