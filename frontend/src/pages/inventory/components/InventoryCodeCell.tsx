import type React from 'react';
import { Typography } from 'antd';

const { Text } = Typography;

interface InventoryCodeCellProps {
  code?: string | null;
  strong?: boolean;
}

export const InventoryCodeCell: React.FC<InventoryCodeCellProps> = ({ code, strong }) => {
  if (!code) {
    return <Text type="secondary">-</Text>;
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        minWidth: 0,
        maxWidth: '100%',
      }}
    >
      <Text strong={strong} ellipsis={{ tooltip: code }} style={{ minWidth: 0, flex: '0 1 auto' }}>
        {code}
      </Text>
      <Text
        copyable={{ text: code, tooltips: ['Sao chép mã', 'Đã sao chép'] }}
        style={{ flexShrink: 0, lineHeight: 1 }}
      />
    </div>
  );
};
