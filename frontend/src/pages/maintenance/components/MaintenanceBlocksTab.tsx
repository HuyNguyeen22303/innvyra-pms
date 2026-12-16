import React, { useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Grid,
  Row,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CloseOutlined,
  ExclamationCircleOutlined,
  EyeOutlined,
  HomeOutlined,
  UnlockOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { ReasonConfirmModal } from '../../../components/modals/ReasonConfirmModal.tsx';
import { ResponsiveFilters } from '../../../components/responsive/ResponsiveFilters.tsx';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import type { CurrentUser } from '../../../types/auth.types.ts';
import type {
  MaintenanceBlockItem,
  MaintenanceBlockStatus,
  OperationRoomInfo,
} from '../../../types/operations.types.ts';
import {
  useMaintenanceBlockList,
  useMaintenanceBlockMutations,
  useMaintenanceBlockStats,
} from '../hooks/useMaintenanceBlocks.ts';
import { BLOCK_STATUS_FILTER_OPTIONS } from '../maintenance.constants.ts';
import { BlockDetailDrawer } from './BlockDetailDrawer.tsx';
import { MaintenanceBlockStatusTag } from './MaintenanceTags.tsx';

const { Paragraph, Text, Title } = Typography;

type BlockActionModal = 'release' | 'cancel' | null;

const KPI_CARD_BODY_STYLE: React.CSSProperties = {
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
};

export interface MaintenanceBlocksTabProps {
  currentUser: CurrentUser | null;
  canManageBlocks: boolean;
}

export const MaintenanceBlocksTab: React.FC<MaintenanceBlocksTabProps> =
  React.memo(({ currentUser, canManageBlocks }) => {
    const screens = Grid.useBreakpoint();
    const hotelId = currentUser?.hotelId;

    const [statusFilter, setStatusFilter] = useState<
      MaintenanceBlockStatus | undefined
    >(undefined);
    const [page, setPage] = useState<number>(1);
    const [pageSize, setPageSize] = useState<number>(10);

    const [detailBlockId, setDetailBlockId] = useState<string | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState<boolean>(false);
    const [actionBlock, setActionBlock] = useState<MaintenanceBlockItem | null>(
      null,
    );
    const [activeModal, setActiveModal] = useState<BlockActionModal>(null);

    const {
      blocks,
      total,
      lastPage,
      hasData,
      isLoading,
      isPlaceholderData,
      isError: isBlocksError,
      refetch: refetchBlocks,
    } = useMaintenanceBlockList({
      hotelId,
      status: statusFilter,
      page,
      pageSize,
    });

    const {
      activeBlocks,
      scheduledBlocks,
      releasedBlocks,
      isError: isBlockStatsError,
      refetch: refetchBlockStats,
    } = useMaintenanceBlockStats(hotelId);

    if (hasData && !isPlaceholderData && page > lastPage) {
      setPage(lastPage);
    }

    const closeActionModal = () => {
      setActiveModal(null);
      setActionBlock(null);
    };

    const { releaseBlockMutation, cancelBlockMutation } =
      useMaintenanceBlockMutations({
        selectedDetailId: isDetailOpen ? detailBlockId : null,
        onReleaseSuccess: closeActionModal,
        onCancelSuccess: closeActionModal,
      });

    const columns = useMemo<ColumnsType<MaintenanceBlockItem>>(
      () => [
        {
          title: 'Mã lệnh',
          dataIndex: 'id',
          key: 'id',
          width: 100,
          render: (id: string) => (
            <Text code style={{ whiteSpace: 'nowrap' }}>
              BLK#{id}
            </Text>
          ),
        },
        {
          title: 'Phòng',
          dataIndex: 'room',
          key: 'room',
          width: 140,
          render: (room: OperationRoomInfo) => (
            <Space size={4} style={{ whiteSpace: 'nowrap' }}>
              <HomeOutlined style={{ color: '#1b4d3e' }} />
              <Text strong style={{ color: '#1b4d3e', fontSize: 15 }}>
                #{room.roomNumber}
              </Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                (T.{room.floorNumber})
              </Text>
            </Space>
          ),
        },
        {
          title: 'Khoảng thời gian khóa',
          key: 'dates',
          width: 230,
          render: (_, record) => {
            const start = dayjs(record.startDate);
            const end = dayjs(record.endDate);
            const nights = end.diff(start, 'day');
            return (
              <div style={{ whiteSpace: 'nowrap' }}>
                <Text strong>
                  {start.format('DD/MM/YYYY')} ➔ {end.format('DD/MM/YYYY')}
                </Text>
                <div>
                  <Tag color="cyan">{nights} đêm giữ chỗ</Tag>
                </div>
              </div>
            );
          },
        },
        {
          title: 'Lý do khóa bảo trì',
          dataIndex: 'reason',
          key: 'reason',
          width: 250,
          render: (reason: string, record) => (
            <div style={{ whiteSpace: 'nowrap' }}>
              <Paragraph ellipsis={{ rows: 1 }} style={{ margin: 0 }}>
                {reason}
              </Paragraph>
              {record.maintenanceTicketId && (
                <Tag color="purple" style={{ marginTop: 4 }}>
                  Liên kết Phiếu #{record.maintenanceTicketId}
                </Tag>
              )}
            </div>
          ),
        },
        {
          title: 'Trạng thái',
          dataIndex: 'status',
          key: 'status',
          width: 200,
          render: (status: MaintenanceBlockStatus) => (
            <div style={{ whiteSpace: 'nowrap' }}>
              <MaintenanceBlockStatusTag status={status} />
            </div>
          ),
        },
        {
          title: 'Thao tác',
          key: 'actions',
          width: 150,
          fixed: screens.xs ? false : 'right',
          render: (_, record) => (
            <Space size={6} style={{ whiteSpace: 'nowrap' }}>
              <Tooltip title="Xem chi tiết & lịch sử dòng thời gian">
                <Button
                  size="small"
                  icon={<EyeOutlined />}
                  onClick={() => {
                    setDetailBlockId(record.id);
                    setIsDetailOpen(true);
                  }}
                />
              </Tooltip>

              {canManageBlocks &&
                ['ACTIVE', 'SCHEDULED'].includes(record.status) && (
                  <Tooltip title="Nghiệm thu kỹ thuật & Mở khóa phòng (Phòng tự động chuyển sang Chờ dọn)">
                    <Button
                      size="small"
                      type="primary"
                      icon={<UnlockOutlined />}
                      style={{
                        background: '#52c41a',
                        borderColor: '#52c41a',
                      }}
                      onClick={() => {
                        setActionBlock(record);
                        setActiveModal('release');
                      }}
                    >
                      Mở khóa
                    </Button>
                  </Tooltip>
                )}

              {canManageBlocks && record.status === 'SCHEDULED' && (
                <Tooltip title="Hủy lệnh bảo trì tương lai">
                  <Button
                    size="small"
                    danger
                    icon={<CloseOutlined />}
                    onClick={() => {
                      setActionBlock(record);
                      setActiveModal('cancel');
                    }}
                  />
                </Tooltip>
              )}
            </Space>
          ),
        },
      ],
      [canManageBlocks, screens.xs],
    );

    return (
      <div>
        <Row
          gutter={[16, 16]}
          className="pms-kpi-row"
          style={{ marginBottom: 20 }}
        >
          <Col xs={24} sm={8}>
            <Card
              variant="borderless"
              className="pms-kpi-card"
              style={{
                height: '100%',
                background: '#fff2f0',
                border: '1px solid #ffccc7',
                borderRadius: 8,
              }}
              styles={{ body: KPI_CARD_BODY_STYLE }}
            >
              <Text type="secondary" style={{ fontSize: 13 }}>
                Đang khóa kỹ thuật
              </Text>
              <Title level={2} style={{ margin: '8px 0 0', color: '#cf1322' }}>
                {activeBlocks}
              </Title>
            </Card>
          </Col>
          <Col xs={24} sm={8}>
            <Card
              variant="borderless"
              className="pms-kpi-card"
              style={{
                height: '100%',
                background: '#fffbe6',
                border: '1px solid #ffe58f',
                borderRadius: 8,
              }}
              styles={{ body: KPI_CARD_BODY_STYLE }}
            >
              <Text type="secondary" style={{ fontSize: 13 }}>
                Đã lên lịch tương lai
              </Text>
              <Title level={2} style={{ margin: '8px 0 0', color: '#d48806' }}>
                {scheduledBlocks}
              </Title>
            </Card>
          </Col>
          <Col xs={24} sm={8}>
            <Card
              variant="borderless"
              className="pms-kpi-card"
              style={{
                height: '100%',
                background: '#f6ffed',
                border: '1px solid #b7eb8f',
                borderRadius: 8,
              }}
              styles={{ body: KPI_CARD_BODY_STYLE }}
            >
              <Text type="secondary" style={{ fontSize: 13 }}>
                Đã mở khóa an toàn
              </Text>
              <Title level={2} style={{ margin: '8px 0 0', color: '#389e0d' }}>
                {releasedBlocks}
              </Title>
            </Card>
          </Col>
        </Row>

        <Card style={{ marginBottom: 16, borderRadius: 8 }}>
          <Row gutter={[12, 12]} align="middle">
            <ResponsiveFilters
              activeCount={Number(Boolean(statusFilter))}
              onReset={() => {
                setStatusFilter(undefined);
                setPage(1);
              }}
            >
              <Col xs={24} sm={12}>
                <Select<MaintenanceBlockStatus | 'ALL' | undefined>
                  placeholder="Lọc theo trạng thái lệnh khóa..."
                  style={{ width: '100%' }}
                  allowClear
                  value={statusFilter}
                  onChange={(value) => {
                    setStatusFilter(!value || value === 'ALL' ? undefined : value);
                    setPage(1);
                  }}
                  options={BLOCK_STATUS_FILTER_OPTIONS}
                />
              </Col>
            </ResponsiveFilters>
          </Row>
        </Card>

        <Card style={{ borderRadius: 8 }}>
          {(isBlocksError || isBlockStatsError) && (
            <Alert
              type="error"
              showIcon
              title="Không tải được dữ liệu lệnh khóa"
              action={
                <Button
                  onClick={() => {
                    void refetchBlocks();
                    void refetchBlockStats();
                  }}
                >
                  Thử lại
                </Button>
              }
            />
          )}
          <Table
            columns={columns}
            dataSource={blocks}
            rowKey="id"
            loading={isLoading}
            scroll={{ x: 1080 }}
            pagination={{
              current: Math.min(page, lastPage),
              pageSize,
              total,
              showSizeChanger: true,
              pageSizeOptions: ['10', '20', '50'],
              onChange: (nextPage, nextSize) => {
                setPage(nextSize === pageSize ? nextPage : 1);
                setPageSize(nextSize);
              },
            }}
          />
        </Card>

        <ReasonConfirmModal
          open={activeModal === 'release'}
          title={
            <Space>
              <UnlockOutlined style={{ color: '#52c41a' }} />
              <span>
                Mở khóa phòng Bảo trì — Phòng #{actionBlock?.room.roomNumber}
              </span>
            </Space>
          }
          okText="Xác nhận Mở khóa"
          confirmLoading={releaseBlockMutation.isPending}
          alert={{
            type: 'info',
            title: 'Nghiệp vụ giải phóng bảo trì',
            description:
              'Khi xác nhận mở khóa: Hệ thống sẽ khôi phục trạng thái hoạt động bình thường cho phòng. Đồng thời phòng sẽ tự động chuyển sang trạng thái Chờ dọn và kích hoạt một nhiệm vụ Buồng phòng để nhân viên làm vệ sinh sạch sẽ trước khi đón khách.',
          }}
          fieldLabel="Ghi chú xác nhận an toàn kỹ thuật:"
          placeholder="VD: Kiểm tra toàn bộ thiết bị điện, nước, điều hòa hoạt động an toàn; đã bàn giao chìa khóa cho buồng phòng..."
          rows={4}
          requiredMessage="Vui lòng nhập ghi chú xác nhận an toàn kỹ thuật!"
          onCancel={closeActionModal}
          onConfirm={(notes) => {
            if (actionBlock) {
              releaseBlockMutation.mutate({ id: actionBlock.id, notes });
            }
          }}
        />

        <ReasonConfirmModal
          open={activeModal === 'cancel'}
          title={
            <Space>
              <ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />
              <span>
                Hủy lệnh Bảo trì tương lai — Lệnh BLK#{actionBlock?.id}
              </span>
            </Space>
          }
          okText="Xác nhận Hủy lệnh"
          okButtonProps={{ danger: true }}
          confirmLoading={cancelBlockMutation.isPending}
          fieldLabel="Lý do hủy lệnh bảo trì:"
          placeholder="VD: Hoãn kế hoạch nâng cấp, ưu tiên phục vụ đoàn khách lớn..."
          rows={3}
          requiredMessage="Vui lòng nhập lý do hủy lệnh bảo trì!"
          onCancel={closeActionModal}
          onConfirm={(reason) => {
            if (actionBlock) {
              cancelBlockMutation.mutate({ id: actionBlock.id, reason });
            }
          }}
        />

        <BlockDetailDrawer
          open={isDetailOpen}
          blockId={detailBlockId}
          currentUser={currentUser}
          onClose={() => {
            setIsDetailOpen(false);
            setDetailBlockId(null);
          }}
        />
      </div>
    );
  });
