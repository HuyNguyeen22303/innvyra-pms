import React, { type CSSProperties, type ReactNode } from 'react';
import { Card, Typography } from 'antd';

const { Title, Text } = Typography;

const KPI_CARD_STYLE: CSSProperties = {
  borderRadius: 8,
  border: '1px solid #e2e8f0',
  height: '100%',
};

const KPI_BODY_STYLE: CSSProperties = {
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
};

export interface DashboardKpiCardProps {
  label: string;
  value: ReactNode;
  color: string;
  titleLevel?: 3 | 4 | 5;
  labelFontSize?: number;
  uppercaseLabel?: boolean;
  valueMarginTop?: number;
}

export const DashboardKpiCard: React.FC<DashboardKpiCardProps> = React.memo(
  ({
    label,
    value,
    color,
    titleLevel = 4,
    labelFontSize = 12,
    uppercaseLabel = false,
    valueMarginTop = 8,
  }) => (
    <Card
      size="small"
      className="pms-kpi-card"
      style={KPI_CARD_STYLE}
      styles={{ body: KPI_BODY_STYLE }}
    >
      <Text
        type="secondary"
        style={{
          fontSize: labelFontSize,
          ...(uppercaseLabel ? { textTransform: 'uppercase' } : undefined),
        }}
      >
        {label}
      </Text>
      <Title
        level={titleLevel}
        style={{ margin: `${valueMarginTop}px 0 0`, color }}
      >
        {value}
      </Title>
    </Card>
  ),
);
