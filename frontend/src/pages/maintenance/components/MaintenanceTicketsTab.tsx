import React, { useEffect, useMemo, useState } from 'react';
import {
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
  CheckCircleOutlined,
  CloseOutlined,
  ExclamationCircleOutlined,
  EyeOutlined,
  HomeOutlined,
  PlayCircleOutlined,
  SearchOutlined,
  UserOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { DebouncedSearchInput } from '../../../components/DebouncedSearchInput.tsx';
import { ReasonConfirmModal } from '../../../components/modals/ReasonConfirmModal.tsx';
import { ResponsiveFilters } from '../../../components/responsive/ResponsiveFilters.tsx';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import type { CurrentUser } from '../../../types/auth.types.ts';
import type {
  MaintenancePriority,
  MaintenanceTicketItem,
  MaintenanceTicketStatus,
  OperationRoomInfo,
} from '../../../types/operations.types.ts';
import { getStaffDisplay } from '../../../utils/staffDirectory.ts';
import {
  useMaintenanceTicketList,
  useMaintenanceTicketMutations,
  useMaintenanceTicketStats,
} from '../hooks/useMaintenanceTickets.ts';
import {
  TICKET_PRIORITY_FILTER_OPTIONS,
  TICKET_STATUS_FILTER_OPTIONS,
} from '../maintenance.constants.ts';
import { AssignTicketModal } from './AssignTicketModal.tsx';
import { CloseTicketModal } from './CloseTicketModal.tsx';
import {
  MaintenancePriorityTag,
  MaintenanceTicketStatusTag,
} from './MaintenanceTags.tsx';
import { TicketDetailDrawer } from './TicketDetailDrawer.tsx';

const { Paragraph, Text, Title } = Typography;

type TicketActionModal = 'assign' | 'resolve' | 'close' | 'cancel' | null;

const KPI_CARD_BODY_STYLE: React.CSSProperties = {
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
};

export interface MaintenanceTicketsTabProps {
  currentUser: CurrentUser | null;
  isAdminOrManager: boolean;
  directoryGeneration: number;
  onTotalChange: (total: number) => void;
}

export const MaintenanceTicketsTab: React.FC<MaintenanceTicketsTabProps> =
  React.memo(({ currentUser, isAdminOrManager, directoryGeneration, onTotalChange }) => {
    const screens = Grid.useBreakpoint();

    const [search, setSearch] = useState<string>('');
    const [statusFilter, setStatusFilter] = useState<
      MaintenanceTicketStatus | undefined
    >(undefined);
    const [priorityFilter, setPriorityFilter] = useState<
      MaintenancePriority | undefined
    >(undefined);
    const [page, setPage] = useState<number>(1);
    const [pageSize, setPageSize] = useState<number>(10);

    const [detailTicketId, setDetailTicketId] = useState<string | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState<boolean>(false);
    const [actionTicket, setActionTicket] =
      useState<MaintenanceTicketItem | null>(null);
    const [activeModal, setActiveModal] = useState<TicketActionModal>(null);

    const { tickets, total, isLoading } = useMaintenanceTicketList({
      search,
      status: statusFilter,
      priority: priorityFilter,
      page,
      pageSize,
    });

    const { openTickets, inProgressTickets, resolvedTickets, closedTickets } =
      useMaintenanceTicketStats();

    useEffect(() => {
      onTotalChange(total);
    }, [total, onTotalChange]);

    const closeActionModal = () => {
      setActiveModal(null);
      setActionTicket(null);
    };

    const {
      assignTicketMutation,
      startRepairMutation,
      resolveTicketMutation,
      closeTicketMutation,
      cancelTicketMutation,
    } = useMaintenanceTicketMutations({
      selectedDetailId: isDetailOpen ? detailTicketId : null,
      onAssignSuccess: closeActionModal,
      onResolveSuccess: closeActionModal,
      onCloseSuccess: closeActionModal,
      onCancelSuccess: closeActionModal,
    });

    const { mutate: startRepair, isPending: isStartingRepair } =
      startRepairMutation;

    const columns = useMemo<ColumnsType<MaintenanceTicketItem>>(
      () => [
        {
          title: 'Mã phiếu',
          dataIndex: 'id',
          key: 'id',
          width: 100,
          render: (id: string) => (
            <Text code style={{ whiteSpace: 'nowrap' }}>
              #{id}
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
          title: 'Tiêu đề sự cố & Mô tả',
          key: 'titleDesc',
          width: 260,
          render: (_, record) => (
            <div style={{ maxWidth: 240 }}>
              <Text
                strong
                ellipsis={{ tooltip: record.title }}
                style={{ display: 'block', fontSize: 14, color: '#262626' }}
              >
                {record.title}
              </Text>
              <Paragraph
                ellipsis={{ rows: 1 }}
                type="secondary"
                style={{ fontSize: 12, margin: '4px 0 0 0' }}
              >
                {record.description}
              </Paragraph>
            </div>
          ),
        },
        {
          title: 'Mức độ ưu tiên',
          dataIndex: 'priority',
          key: 'priority',
          width: 130,
          render: (priority: MaintenancePriority) => (
            <div style={{ whiteSpace: 'nowrap' }}>
              <MaintenancePriorityTag priority={priority} />
            </div>
          ),
        },
        {
          title: 'Trạng thái',
          dataIndex: 'status',
          key: 'status',
          width: 180,
          render: (status: MaintenanceTicketStatus) => (
            <div style={{ whiteSpace: 'nowrap' }}>
              <MaintenanceTicketStatusTag status={status} />
            </div>
          ),
        },
        {
          title: 'Kỹ thuật viên',
          dataIndex: 'assignedTo',
          key: 'assignedTo',
          width: 210,
          render: (staffId: string | null) => {
            if (!staffId) {
              return (
                <Tag color="orange" style={{ whiteSpace: 'nowrap' }}>
                  Chưa phân công
                </Tag>
              );
            }
            const staff = getStaffDisplay(staffId, currentUser);
            return (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: 2,
                  minWidth: 0,
                  width: '100%',
                  maxWidth: '100%',
                }}
              >
                <Space size={4} style={{ minWidth: 0, maxWidth: '100%' }}>
                  <UserOutlined style={{ color: '#1b4d3e', flexShrink: 0 }} />
                  <Text
                    strong
                    ellipsis={{ tooltip: staff.fullName }}
                    style={{
                      color: '#1b4d3e',
                      display: 'block',
                      minWidth: 0,
                      maxWidth: 160,
                    }}
                  >
                    {staff.fullName}
                  </Text>
                </Space>
                <Tooltip title={staff.roleTitle}>
                  <Tag
                    color={staff.color}
                    style={{
                      fontSize: 10,
                      margin: 0,
                      padding: '0 4px',
                      lineHeight: '18px',
                      maxWidth: '100%',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {staff.roleTitle}
                  </Tag>
                </Tooltip>
              </div>
            );
          },
        },
        {
          title: 'Thời gian báo',
          dataIndex: 'reportedAt',
          key: 'reportedAt',
          width: 150,
          render: (date: string) => (
            <span style={{ whiteSpace: 'nowrap' }}>
              {dayjs(date).format('DD/MM/YYYY HH:mm')}
            </span>
          ),
        },
        {
          title: 'Thao tác',
          key: 'actions',
          width: 180,
          fixed: screens.xs ? false : 'right',
          render: (_, record) => {
            const isAssignedToMe =
              String(record.assignedTo) === String(currentUser?.id);

            return (
              <Space size={6} wrap>
                <Tooltip title="Xem chi tiết & lịch sử dòng thời gian">
                  <Button
                    size="small"
                    icon={<EyeOutlined />}
                    onClick={() => {
                      setDetailTicketId(record.id);
                      setIsDetailOpen(true);
                    }}
                  />
                </Tooltip>

                {isAdminOrManager &&
                  ['OPEN', 'ASSIGNED'].includes(record.status) && (
                    <Tooltip title="Phân công kỹ thuật viên">
                      <Button
                        size="small"
                        icon={<UserSwitchOutlined />}
                        onClick={() => {
                          setActionTicket(record);
                          setActiveModal('assign');
                        }}
                      />
                    </Tooltip>
                  )}

                {record.status === 'ASSIGNED' &&
                  (isAssignedToMe || isAdminOrManager) && (
                    <Tooltip title="Bắt đầu sửa chữa">
                      <Button
                        size="small"
                        type="primary"
                        icon={<PlayCircleOutlined />}
                        style={{
                          background: '#1b4d3e',
                          borderColor: '#1b4d3e',
                        }}
                        loading={isStartingRepair}
                        onClick={() => startRepair(record.id)}
                      >
                        Bắt đầu
                      </Button>
                    </Tooltip>
                  )}

                {record.status === 'IN_PROGRESS' &&
                  (isAssignedToMe || isAdminOrManager) && (
                    <Tooltip title="Báo cáo hoàn thành sửa chữa">
                      <Button
                        size="small"
                        type="primary"
                        icon={<CheckCircleOutlined />}
                        style={{
                          background: '#722ed1',
                          borderColor: '#722ed1',
                        }}
                        onClick={() => {
                          setActionTicket(record);
                          setActiveModal('resolve');
                        }}
                      >
                        Báo xong
                      </Button>
                    </Tooltip>
                  )}

                {isAdminOrManager && record.status === 'RESOLVED' && (
                  <Tooltip title="Nghiệm thu và đóng phiếu">
                    <Button
                      size="small"
                      type="primary"
                      style={{
                        background: '#52c41a',
                        borderColor: '#52c41a',
                      }}
                      icon={<CheckCircleOutlined />}
                      onClick={() => {
                        setActionTicket(record);
                        setActiveModal('close');
                      }}
                    >
                      Đóng phiếu
                    </Button>
                  </Tooltip>
                )}

                {isAdminOrManager &&
                  ['OPEN', 'ASSIGNED'].includes(record.status) && (
                    <Tooltip title="Hủy phiếu">
                      <Button
                        size="small"
                        danger
                        icon={<CloseOutlined />}
                        onClick={() => {
                          setActionTicket(record);
                          setActiveModal('cancel');
                        }}
                      />
                    </Tooltip>
                  )}
              </Space>
            );
          },
        },
      ],
      [currentUser, isAdminOrManager, isStartingRepair, screens.xs, startRepair],
    );

    return (
      <div>
        <Row
          gutter={[16, 16]}
          className="pms-kpi-row pms-kpi-row--counts"
          style={{ marginBottom: 20 }}
        >
          <Col xs={12} sm={6}>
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
                Mới báo cáo
              </Text>
              <Title level={2} style={{ margin: '8px 0 0', color: '#cf1322' }}>
                {openTickets}
              </Title>
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card
              variant="borderless"
              className="pms-kpi-card"
              style={{
                height: '100%',
                background: '#e6f7ff',
                border: '1px solid #91d5ff',
                borderRadius: 8,
              }}
              styles={{ body: KPI_CARD_BODY_STYLE }}
            >
              <Text type="secondary" style={{ fontSize: 13 }}>
                Đang xử lý
              </Text>
              <Title level={2} style={{ margin: '8px 0 0', color: '#096dd9' }}>
                {inProgressTickets}
              </Title>
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card
              variant="borderless"
              className="pms-kpi-card"
              style={{
                height: '100%',
                background: '#f9f0ff',
                border: '1px solid #d3adf7',
                borderRadius: 8,
              }}
              styles={{ body: KPI_CARD_BODY_STYLE }}
            >
              <Text type="secondary" style={{ fontSize: 13 }}>
                Đã sửa xong
              </Text>
              <Title level={2} style={{ margin: '8px 0 0', color: '#722ed1' }}>
                {resolvedTickets}
              </Title>
            </Card>
          </Col>
          <Col xs={12} sm={6}>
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
                Đã nghiệm thu
              </Text>
              <Title level={2} style={{ margin: '8px 0 0', color: '#389e0d' }}>
                {closedTickets}
              </Title>
            </Card>
          </Col>
        </Row>

        <Card style={{ marginBottom: 16, borderRadius: 8 }}>
          <Row gutter={[12, 12]} align="middle">
            <Col xs={24} sm={8}>
              <DebouncedSearchInput
                placeholder="Tìm theo tiêu đề, mô tả hoặc số phòng..."
                prefix={<SearchOutlined />}
                value={search}
                onChange={(val) => {
                  setSearch(val);
                  setPage(1);
                }}
                allowClear
              />
            </Col>
            <ResponsiveFilters
              activeCount={
                Number(Boolean(statusFilter)) + Number(Boolean(priorityFilter))
              }
              onReset={() => {
                setStatusFilter(undefined);
                setPriorityFilter(undefined);
                setPage(1);
              }}
            >
              <Col xs={12} sm={8}>
                <Select<MaintenanceTicketStatus | 'ALL' | undefined>
                  placeholder="Lọc theo trạng thái phiếu..."
                  style={{ width: '100%' }}
                  allowClear
                  value={statusFilter}
                  onChange={(value) => {
                    setStatusFilter(!value || value === 'ALL' ? undefined : value);
                    setPage(1);
                  }}
                  options={TICKET_STATUS_FILTER_OPTIONS}
                />
              </Col>
              <Col xs={12} sm={8}>
                <Select<MaintenancePriority | 'ALL' | undefined>
                  placeholder="Lọc mức độ ưu tiên..."
                  style={{ width: '100%' }}
                  allowClear
                  value={priorityFilter}
                  onChange={(value) => {
                    setPriorityFilter(!value || value === 'ALL' ? undefined : value);
                    setPage(1);
                  }}
                  options={TICKET_PRIORITY_FILTER_OPTIONS}
                />
              </Col>
            </ResponsiveFilters>
          </Row>
        </Card>

        <Card style={{ borderRadius: 8 }}>
          <Table
            columns={columns}
            dataSource={tickets}
            rowKey="id"
            loading={isLoading}
            scroll={{ x: 1320 }}
            pagination={{
              current: page,
              pageSize,
              total,
              showSizeChanger: true,
              pageSizeOptions: ['10', '20', '50'],
              showTotal: (count) => `Tổng cộng ${count} phiếu sự cố`,
              onChange: (nextPage, nextSize) => {
                setPage(nextPage);
                setPageSize(nextSize);
              },
            }}
          />
        </Card>

        <AssignTicketModal
          open={activeModal === 'assign'}
          ticket={actionTicket}
          directoryGeneration={directoryGeneration}
          confirmLoading={assignTicketMutation.isPending}
          onCancel={closeActionModal}
          onConfirm={(id, staffId) =>
            assignTicketMutation.mutate({ id, staffId })
          }
        />

        <ReasonConfirmModal
          open={activeModal === 'resolve'}
          title={
            <Space>
              <CheckCircleOutlined style={{ color: '#722ed1' }} />
              <span>Báo cáo hoàn thành sửa chữa — Phiếu #{actionTicket?.id}</span>
            </Space>
          }
          okText="Gửi báo cáo hoàn thành"
          confirmLoading={resolveTicketMutation.isPending}
          alert={{
            type: 'info',
            title: 'Báo cáo kỹ thuật',
            description:
              'Sau khi gửi, phiếu sẽ chuyển sang RESOLVED (Đã sửa xong). Quản lý hoặc Giám sát sẽ kiểm tra nghiệm thu trước khi đóng phiếu.',
          }}
          fieldLabel="Ghi chú kết quả sửa chữa:"
          placeholder="VD: Đã thay thế van cấp nước mới, kiểm tra áp lực nước bình thường, vệ sinh lưới lọc điều hòa..."
          rows={4}
          requiredMessage="Vui lòng nhập ghi chú kết quả sửa chữa!"
          onCancel={closeActionModal}
          onConfirm={(notes) => {
            if (actionTicket) {
              resolveTicketMutation.mutate({ id: actionTicket.id, notes });
            }
          }}
        />

        <CloseTicketModal
          open={activeModal === 'close'}
          ticket={actionTicket}
          confirmLoading={closeTicketMutation.isPending}
          onCancel={closeActionModal}
          onConfirm={(id) => closeTicketMutation.mutate(id)}
        />

        <ReasonConfirmModal
          open={activeModal === 'cancel'}
          title={
            <Space>
              <ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />
              <span>Hủy phiếu sự cố #{actionTicket?.id}</span>
            </Space>
          }
          okText="Xác nhận Hủy phiếu"
          okButtonProps={{ danger: true }}
          confirmLoading={cancelTicketMutation.isPending}
          fieldLabel="Lý do hủy phiếu:"
          placeholder="VD: Khách báo nhầm, sự cố tự khắc phục, tạo trùng phiếu..."
          rows={3}
          requiredMessage="Vui lòng nhập lý do hủy phiếu sự cố!"
          onCancel={closeActionModal}
          onConfirm={(reason) => {
            if (actionTicket) {
              cancelTicketMutation.mutate({ id: actionTicket.id, reason });
            }
          }}
        />

        <TicketDetailDrawer
          open={isDetailOpen}
          ticketId={detailTicketId}
          currentUser={currentUser}
          onClose={() => {
            setIsDetailOpen(false);
            setDetailTicketId(null);
          }}
        />
      </div>
    );
  });
