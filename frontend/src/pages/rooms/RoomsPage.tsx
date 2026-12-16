import React, { useCallback, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Form,
  Grid,
  InputNumber,
  Pagination,
  Radio,
  Row,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
} from 'antd';
import {
  AppstoreOutlined,
  PlusOutlined,
  ReloadOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { DebouncedSearchInput } from '../../components/DebouncedSearchInput.tsx';
import { ResponsiveFilters } from '../../components/responsive/ResponsiveFilters.tsx';
import { useAuthStore } from '../../store/authStore.ts';
import type {
  HousekeepingStatus,
  PhysicalStatus,
  RoomItem,
} from '../../types/rooms.types.ts';
import type { RoomFormValues } from './components/RoomFormModal.tsx';
import { RoomGrid } from './components/RoomGrid.tsx';
import {
  RoomModals,
  type RoomStatusFormValues,
} from './components/RoomStatusModal.tsx';
import { RoomTable } from './components/RoomTable.tsx';
import { useRooms } from './hooks/useRooms.ts';

const { Title, Paragraph } = Typography;

export const RoomsPage: React.FC = () => {
  const screens = Grid.useBreakpoint();
  const { user } = useAuthStore();
  const [form] = Form.useForm<RoomFormValues>();
  const [statusForm] = Form.useForm<RoomStatusFormValues>();

  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<RoomItem | null>(null);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [statusTargetRoom, setStatusTargetRoom] = useState<RoomItem | null>(null);

  const canManage = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const handleCreateSuccess = useCallback(() => {
    setIsModalOpen(false);
    form.resetFields();
  }, [form]);

  const handleUpdateSuccess = useCallback(() => {
    setIsModalOpen(false);
    setIsStatusModalOpen(false);
    setEditingRoom(null);
    setStatusTargetRoom(null);
    form.resetFields();
  }, [form]);

  const {
    roomTypes,
    rooms,
    total,
    isFetching,
    isError,
    refetch,
    page,
    setPage,
    pageSize,
    setPageSize,
    selectedFloor,
    setSelectedFloor,
    selectedRoomType,
    setSelectedRoomType,
    selectedHK,
    setSelectedHK,
    selectedPhysical,
    setSelectedPhysical,
    searchNumber,
    setSearchNumber,
    resetFilters,
    createRoom,
    updateRoom,
    toggleRoomActive,
    isCreating,
    isUpdating,
  } = useRooms({
    onCreateSuccess: handleCreateSuccess,
    onUpdateSuccess: handleUpdateSuccess,
  });

  const handleOpenCreate = useCallback(() => {
    setEditingRoom(null);
    setIsModalOpen(true);
  }, []);

  const handleOpenEdit = useCallback(
    (record: RoomItem) => {
      form.setFieldsValue({
        roomNumber: record.roomNumber,
        floorNumber: record.floorNumber,
        roomTypeId: record.roomTypeId,
        physicalStatus: record.physicalStatus,
        housekeepingStatus: record.housekeepingStatus,
        notes: record.notes ?? undefined,
        isActive: record.isActive,
      });
      setEditingRoom(record);
      setIsModalOpen(true);
    },
    [form],
  );

  const handleOpenQuickStatus = useCallback(
    (record: RoomItem) => {
      if (!canManage) return;
      statusForm.setFieldsValue({
        physicalStatus: record.physicalStatus,
        housekeepingStatus: record.housekeepingStatus,
        notes: record.notes ?? undefined,
      });
      setStatusTargetRoom(record);
      setIsStatusModalOpen(true);
    },
    [canManage, statusForm],
  );

  const handleCancelRoomForm = useCallback(() => {
    setIsModalOpen(false);
    setEditingRoom(null);
    form.resetFields();
  }, [form]);

  const handleCancelStatusForm = useCallback(() => {
    setIsStatusModalOpen(false);
    setStatusTargetRoom(null);
  }, []);

  const handleSubmit = useCallback(
    (values: RoomFormValues) => {
      if (editingRoom) {
        updateRoom({
          id: editingRoom.id,
          data: {
            floorNumber: Number(values.floorNumber),
            roomTypeId: values.roomTypeId,
            physicalStatus: values.physicalStatus,
            notes: values.notes,
            isActive: values.isActive,
          },
        });
      } else {
        createRoom({
          roomNumber: values.roomNumber.trim(),
          floorNumber: Number(values.floorNumber),
          roomTypeId: values.roomTypeId,
          physicalStatus: values.physicalStatus || 'ACTIVE',
          housekeepingStatus: 'DIRTY',
          notes: values.notes,
          isActive: values.isActive ?? true,
        });
      }
    },
    [editingRoom, updateRoom, createRoom],
  );

  const handleQuickStatusSubmit = useCallback(
    (values: RoomStatusFormValues) => {
      if (!statusTargetRoom) return;
      updateRoom({
        id: statusTargetRoom.id,
        data: {
          physicalStatus: values.physicalStatus,
          housekeepingStatus: values.housekeepingStatus,
          notes: values.notes,
        },
      });
    },
    [statusTargetRoom, updateRoom],
  );

  const activeFilterCount = [
    selectedFloor,
    selectedRoomType,
    selectedHK,
    selectedPhysical,
  ].filter((value) => value !== undefined).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Space align="center" size="middle">
            <Title
              level={2}
              style={{ margin: 0, color: '#0f172a', fontWeight: 700 }}
            >
              Quản lý Phòng vật lý
            </Title>
            <Tag color="cyan">{rooms.length} phòng</Tag>
          </Space>
          <Paragraph
            style={{ marginTop: 4, marginBottom: 0, color: '#475569', fontSize: 13 }}
          >
            Theo dõi trạng thái dọn phòng, lưu trú thực tế và bảo trì kỹ thuật.
          </Paragraph>
        </div>

        <Space wrap>
          <Radio.Group
            value={viewMode}
            onChange={(e) => setViewMode(e.target.value)}
            buttonStyle="solid"
          >
            <Radio.Button value="grid">
              <AppstoreOutlined /> Lưới phòng
            </Radio.Button>
            <Radio.Button value="table">
              <UnorderedListOutlined /> Bảng danh sách
            </Radio.Button>
          </Radio.Group>

          <Button
            icon={<ReloadOutlined />}
            onClick={() => refetch()}
            loading={isFetching}
          >
            Làm mới
          </Button>

          {canManage && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={handleOpenCreate}
              style={{ backgroundColor: '#1b4d3e', borderColor: '#1b4d3e' }}
            >
              Thêm phòng mới
            </Button>
          )}
        </Space>
      </div>

      <Card
        variant="outlined"
        style={{
          borderRadius: 12,
          borderColor: '#e2e8f0',
          backgroundColor: '#ffffff',
          boxShadow: '0 1px 3px rgba(15,23,42,0.03)',
        }}
        styles={{ body: { padding: '14px 18px' } }}
      >
        <Row gutter={[12, 12]} align="middle">
          <Col xs={24} sm={12} md={6}>
            <DebouncedSearchInput
              placeholder="Tìm số phòng (VD: 101, 302)..."
              value={searchNumber}
              onChange={(val) => {
                setSearchNumber(val);
                setPage(1);
              }}
              allowClear
            />
          </Col>

          <ResponsiveFilters
            activeCount={activeFilterCount}
            onReset={resetFilters}
          >
            <Col xs={12} sm={6} md={4}>
              <InputNumber
                aria-label="Số tầng"
                placeholder="Nhập số tầng"
                precision={0}
                min={-32768}
                max={32767}
                style={{ width: '100%' }}
                value={selectedFloor ?? null}
                onChange={(val) => {
                  setSelectedFloor(val ?? undefined);
                  setPage(1);
                }}
              />
            </Col>

            <Col xs={12} sm={6} md={5}>
              <Select
                placeholder="Loại phòng"
                allowClear
                style={{ width: '100%' }}
                value={selectedRoomType}
                onChange={(val) => {
                  setSelectedRoomType(!val || val === 'ALL' ? undefined : val);
                  setPage(1);
                }}
                options={[
                  { label: 'Tất cả loại phòng', value: 'ALL' },
                  ...roomTypes.map((t) => ({
                    label: `${t.code} - ${t.name}`,
                    value: t.id,
                  })),
                ]}
              />
            </Col>

            <Col xs={12} sm={6} md={4}>
              <Select<HousekeepingStatus | 'ALL'>
                placeholder="Vệ sinh"
                allowClear
                style={{ width: '100%' }}
                value={selectedHK}
                onChange={(val) => {
                  setSelectedHK(!val || val === 'ALL' ? undefined : val);
                  setPage(1);
                }}
                options={[
                  { label: 'Tất cả trạng thái vệ sinh', value: 'ALL' },
                  { label: 'Sẵn sàng', value: 'READY' },
                  { label: 'Chờ dọn', value: 'DIRTY' },
                  { label: 'Đang dọn', value: 'CLEANING' },
                  { label: 'Chờ kiểm tra', value: 'INSPECTION' },
                ]}
              />
            </Col>

            <Col xs={12} sm={6} md={5}>
              <Select<PhysicalStatus | 'ALL'>
                placeholder="Vận hành"
                allowClear
                style={{ width: '100%' }}
                value={selectedPhysical}
                onChange={(val) => {
                  setSelectedPhysical(!val || val === 'ALL' ? undefined : val);
                  setPage(1);
                }}
                options={[
                  { label: 'Tất cả trạng thái vận hành', value: 'ALL' },
                  { label: 'Bình thường', value: 'ACTIVE' },
                  { label: 'Bảo trì', value: 'MAINTENANCE' },
                  { label: 'Ngừng phục vụ (OOS)', value: 'OUT_OF_SERVICE' },
                ]}
              />
            </Col>
          </ResponsiveFilters>
        </Row>
      </Card>

      {isError ? (
        <Alert
          type="error"
          showIcon
          title="Chưa tải được danh sách phòng"
          action={<Button onClick={() => refetch()}>Thử lại</Button>}
        />
      ) : viewMode === 'grid' && rooms.length > 0 ? (
        <Spin spinning={isFetching}>
          <RoomGrid rooms={rooms} onOpenQuickStatus={handleOpenQuickStatus} />
        </Spin>
      ) : (
        <RoomTable
          rooms={rooms}
          loading={isFetching}
          canManage={canManage}
          onEdit={handleOpenEdit}
          onToggleActive={toggleRoomActive}
        />
      )}

      {!isError && total > 0 && (
        <Pagination
          current={page}
          pageSize={pageSize}
          total={total}
          disabled={isFetching}
          showTotal={(count) => `Tổng số: ${count} phòng`}
          showSizeChanger
          pageSizeOptions={[30, 60, 90, 100]}
          onChange={(next, size) => {
            setPage(size === pageSize ? next : 1);
            setPageSize(size);
          }}
        />
      )}

      <RoomModals
        open={isModalOpen}
        editingRoom={editingRoom}
        roomTypes={roomTypes}
        screensXs={!screens.md}
        form={form}
        submitting={isCreating || isUpdating}
        onSubmit={handleSubmit}
        onCancel={handleCancelRoomForm}
        statusOpen={isStatusModalOpen}
        statusTargetRoom={statusTargetRoom}
        statusForm={statusForm}
        statusSubmitting={isUpdating}
        onQuickStatusSubmit={handleQuickStatusSubmit}
        onStatusCancel={handleCancelStatusForm}
      />
    </div>
  );
};
