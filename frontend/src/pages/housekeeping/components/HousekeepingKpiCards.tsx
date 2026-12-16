import React from 'react';
import { Card, Col, Row, Typography } from 'antd';

const { Text, Title } = Typography;

const KPI_BODY_STYLE: React.CSSProperties = {
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
};

export interface HousekeepingKpiCardsProps {
  pendingCount: number;
  inProgressCount: number;
  awaitingCount: number;
  completedCount: number;
}

export const HousekeepingKpiCards: React.FC<HousekeepingKpiCardsProps> =
  React.memo(({ pendingCount, inProgressCount, awaitingCount, completedCount }) => {
    const cards = [
      {
        label: 'Chờ dọn dẹp',
        value: pendingCount,
        background: '#fffbe6',
        border: '1px solid #ffe58f',
        color: '#d48806',
      },
      {
        label: 'Đang làm vệ sinh',
        value: inProgressCount,
        background: '#e6f7ff',
        border: '1px solid #91d5ff',
        color: '#096dd9',
      },
      {
        label: 'Chờ nghiệm thu',
        value: awaitingCount,
        background: '#f9f0ff',
        border: '1px solid #d3adf7',
        color: '#722ed1',
      },
      {
        label: 'Đã hoàn thành',
        value: completedCount,
        background: '#f6ffed',
        border: '1px solid #b7eb8f',
        color: '#389e0d',
      },
    ];

    return (
      <Row
        gutter={[16, 16]}
        className="pms-kpi-row pms-kpi-row--counts"
        style={{ marginBottom: 24 }}
      >
        {cards.map((card) => (
          <Col xs={12} sm={6} key={card.label}>
            <Card
              variant="borderless"
              className="pms-kpi-card"
              style={{
                height: '100%',
                background: card.background,
                border: card.border,
                borderRadius: 8,
              }}
              styles={{ body: KPI_BODY_STYLE }}
            >
              <Text
                type="secondary"
                style={{ fontSize: 13, display: 'block' }}
              >
                {card.label}
              </Text>
              <Title level={2} style={{ margin: '8px 0 0', color: card.color }}>
                {card.value}
              </Title>
            </Card>
          </Col>
        ))}
      </Row>
    );
  });
