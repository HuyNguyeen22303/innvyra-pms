import React, { useCallback, useState } from 'react';
import {
  Alert,
  App as AntdApp,
  Avatar,
  Button,
  Card,
  Col,
  Form,
  Grid,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import {
  GlobalOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  UserOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { guestsApi } from '../../api/guests.api.ts';
import { DebouncedSearchInput } from '../../components/DebouncedSearchInput.tsx';
import { ResponsiveFilters } from '../../components/responsive/ResponsiveFilters.tsx';
import { useAuthStore } from '../../store/authStore.ts';
import type { GuestDetail, GuestSummary } from '../../types/guests.types.ts';
import {
  guestFormPayload,
  type GuestFormValues,
} from '../../utils/guestForm.ts';
import { GuestDetailDrawer } from './components/GuestDetailDrawer.tsx';
import { GuestFormModal } from './components/GuestFormModal.tsx';
import { GuestsTable } from './components/GuestsTable.tsx';
import { useGuests } from './hooks/useGuests.ts';

const { Title, Text, Paragraph } = Typography;

export const GuestsPage: React.FC = () => {
  const { message: appMessage } = AntdApp.useApp();
  const screens = Grid.useBreakpoint();
  const { user } = useAuthStore();
  const [form] = Form.useForm<GuestFormValues>();

  const [guestsPageSize, setGuestsPageSize] = useState<number>(10);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGuest, setEditingGuest] = useState<GuestDetail | null>(null);
  const [selectedGuestId, setSelectedGuestId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const canWrite =
    user?.role === 'ADMIN' ||
    user?.role === 'MANAGER' ||
    user?.role === 'RECEPTIONIST';
  const canDelete = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const isAccountant = user?.role === 'ACCOUNTANT';

  const handleCreateSuccess = useCallback(() => {
    setIsModalOpen(false);
    form.resetFields();
  }, [form]);

  const handleUpdateSuccess = useCallback(() => {
    setIsModalOpen(false);
    setEditingGuest(null);
    form.resetFields();
  }, [form]);

  const handleDeleteSuccess = useCallback(() => {
    setIsDrawerOpen(false);
    setSelectedGuestId(null);
  }, []);

  const {
    tableGuests,
    stats,
    isLoading,
    isFetching,
    refetch,
    guestDetail,
    isDetailLoading,
    searchKeyword,
    setSearchKeyword,
    selectedNationality,
    setSelectedNationality,
    sortBy,
    setSortBy,
    createGuest,
    updateGuest,
    deleteGuest,
    isSubmitting,
  } = useGuests({
    selectedGuestId,
    onCreateSuccess: handleCreateSuccess,
    onUpdateSuccess: handleUpdateSuccess,
    onDeleteSuccess: handleDeleteSuccess,
  });

  const handleOpenCreate = useCallback(() => {
    setEditingGuest(null);
    form.resetFields();
    form.setFieldsValue({
      nationality: 'Việt Nam',
      gender: 'UNSPECIFIED',
    });
    setIsModalOpen(true);
  }, [form]);

  const handleOpenEdit = useCallback(
    async (record: GuestSummary) => {
      try {
        const res = await guestsApi.getById(record.id);
        const detail = res.data;
        form.resetFields();
        form.setFieldsValue({
          fullName: detail.fullName,
          phone: detail.phone,
          email: detail.email,
          dateOfBirth: detail.dateOfBirth ? dayjs(detail.dateOfBirth) : null,
          gender: detail.gender || 'UNSPECIFIED',
          nationality: detail.nationality || 'Việt Nam',
          documentType: detail.documentType,
          documentNumber: detail.documentNumber,
          address: detail.address,
          notes: detail.notes,
        });
        setEditingGuest(detail);
        setIsModalOpen(true);
      } catch {
        appMessage.error('Không thể lấy thông tin chi tiết để chỉnh sửa.');
      }
    },
    [appMessage, form],
  );

  const handleOpenDetail = useCallback((record: GuestSummary) => {
    setSelectedGuestId(record.id);
    setIsDrawerOpen(true);
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setIsDrawerOpen(false);
    setSelectedGuestId(null);
  }, []);

  const handleEditFromDrawer = useCallback(
    (detail: GuestDetail) => {
      setIsDrawerOpen(false);
      void handleOpenEdit(detail);
    },
    [handleOpenEdit],
  );

  const handleCloseModal = useCallback(() => {
    setIsModalOpen(false);
    setEditingGuest(null);
  }, []);

  const handleSubmit = useCallback(
    (values: GuestFormValues) => {
      const payload = guestFormPayload(values);
      if (editingGuest) {
        updateGuest({ id: editingGuest.id, data: payload });
      } else {
        createGuest(payload);
      }
    },
    [createGuest, editingGuest, updateGuest],
  );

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
              Hồ sơ Khách hàng & Định danh
            </Title>
            <Tag color="cyan">{stats.total} hồ sơ</Tag>
          </Space>
          <Paragraph
            style={{
              marginTop: 4,
              marginBottom: 0,
              color: '#475569',
              fontSize: 13,
            }}
          >
            Quản lý thông tin định danh lưu trú, số CCCD/Hộ chiếu được mã hóa an
            toàn và liên lạc khách sạn.
          </Paragraph>
        </div>

        <Space wrap>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => refetch()}
            loading={isFetching}
          >
            Làm mới
          </Button>

          {canWrite && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={handleOpenCreate}
              style={{ backgroundColor: '#1b4d3e', borderColor: '#1b4d3e' }}
            >
              Thêm khách hàng mới
            </Button>
          )}
        </Space>
      </div>

      {isAccountant && (
        <Alert
          title="Chính sách bảo vệ dữ liệu định danh khách hàng"
          description="Bạn đang truy cập hệ thống với vai trò Kế toán. Theo chính sách bảo mật khách sạn, các thông tin định danh cá nhân nhạy cảm (Số điện thoại, Email, Số CCCD/Hộ chiếu) được mã hóa bảo vệ; bạn chỉ có quyền tra cứu Mã và Họ tên khách hàng để phục vụ đối soát hóa đơn / Folio."
          type="info"
          showIcon
          icon={<SafetyCertificateOutlined style={{ color: '#0284c7' }} />}
          style={{
            borderRadius: 8,
            backgroundColor: '#f0f9ff',
            borderColor: '#bae6fd',
          }}
        />
      )}

      <Row gutter={[16, 16]} className="pms-kpi-row pms-kpi-row--counts">
        <Col xs={24} sm={isAccountant ? 24 : 8}>
          <Card
            variant="outlined"
            className="pms-kpi-card"
            style={{
              height: '100%',
              borderRadius: 12,
              borderColor: '#e2e8f0',
              boxShadow: '0 1px 3px rgba(15,23,42,0.04)',
            }}
            styles={{
              body: { height: '100%', display: 'flex', alignItems: 'center' },
            }}
          >
            <Space align="center">
              <Avatar
                size={44}
                style={{ backgroundColor: '#ecfdf5', color: '#1b4d3e' }}
                icon={<UserOutlined style={{ fontSize: 22 }} />}
              />
              <div>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Tổng hồ sơ khách
                </Text>
                <div style={{ fontSize: 22, fontWeight: 700, color: '#0f172a' }}>
                  {stats.total}
                </div>
              </div>
            </Space>
          </Card>
        </Col>

        {!isAccountant && (
          <>
            <Col xs={12} sm={8}>
              <Card
                variant="outlined"
                className="pms-kpi-card"
                style={{
                  height: '100%',
                  borderRadius: 12,
                  borderColor: '#e2e8f0',
                  boxShadow: '0 1px 3px rgba(15,23,42,0.04)',
                }}
                styles={{
                  body: {
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                  },
                }}
              >
                <Space align="center">
                  <Avatar
                    size={44}
                    style={{ backgroundColor: '#eff6ff', color: '#2563eb' }}
                    icon={<GlobalOutlined style={{ fontSize: 22 }} />}
                  />
                  <div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Khách nội địa (Việt Nam)
                    </Text>
                    <div
                      style={{ fontSize: 22, fontWeight: 700, color: '#0f172a' }}
                    >
                      {stats.domestic}
                    </div>
                  </div>
                </Space>
              </Card>
            </Col>

            <Col xs={12} sm={8}>
              <Card
                variant="outlined"
                className="pms-kpi-card"
                style={{
                  height: '100%',
                  borderRadius: 12,
                  borderColor: '#e2e8f0',
                  boxShadow: '0 1px 3px rgba(15,23,42,0.04)',
                }}
                styles={{
                  body: {
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                  },
                }}
              >
                <Space align="center">
                  <Avatar
                    size={44}
                    style={{ backgroundColor: '#fef3c7', color: '#d97706' }}
                    icon={
                      <SafetyCertificateOutlined style={{ fontSize: 22 }} />
                    }
                  />
                  <div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Khách quốc tế
                    </Text>
                    <div
                      style={{ fontSize: 22, fontWeight: 700, color: '#0f172a' }}
                    >
                      {stats.international}
                    </div>
                  </div>
                </Space>
              </Card>
            </Col>
          </>
        )}
      </Row>

      <Card
        variant="outlined"
        style={{
          borderRadius: 12,
          borderColor: '#cbd5e1',
          boxShadow: '0 1px 3px rgba(15,23,42,0.04)',
        }}
      >
        <Row gutter={[16, 16]} align="middle">
          <Col xs={24} md={isAccountant ? 24 : 10}>
            <DebouncedSearchInput
              placeholder={
                isAccountant
                  ? 'Tìm theo tên khách hàng...'
                  : 'Tìm theo Tên khách hàng, SĐT, Email...'
              }
              prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
              value={searchKeyword}
              onChange={(val) => setSearchKeyword(val)}
              allowClear
              style={{ width: '100%' }}
            />
          </Col>

          {!isAccountant && (
            <ResponsiveFilters
              activeCount={selectedNationality ? 1 : 0}
              onReset={() => setSelectedNationality(undefined)}
            >
              <Col xs={12} md={7}>
                <Select
                  placeholder="Quốc tịch"
                  allowClear
                  style={{ width: '100%' }}
                  value={selectedNationality || 'ALL'}
                  onChange={(val) =>
                    setSelectedNationality(
                      val === 'ALL' || !val ? undefined : val,
                    )
                  }
                  options={[
                    { label: 'Tất cả quốc tịch', value: 'ALL' },
                    { label: 'Việt Nam', value: 'VIETNAM' },
                    { label: 'Ngoại quốc', value: 'FOREIGN' },
                  ]}
                />
              </Col>

              <Col xs={12} md={7}>
                <Select
                  placeholder="Sắp xếp danh sách"
                  style={{ width: '100%' }}
                  value={sortBy}
                  onChange={setSortBy}
                  options={[
                    { label: 'Tên khách hàng (A - Z)', value: 'fullName' },
                    { label: 'Ngày tạo mới nhất', value: 'createdAt' },
                  ]}
                />
              </Col>
            </ResponsiveFilters>
          )}
        </Row>
      </Card>

      <GuestsTable
        guests={tableGuests}
        loading={isLoading}
        pageSize={guestsPageSize}
        onPageSizeChange={setGuestsPageSize}
        hasActiveFilter={Boolean(searchKeyword.trim() || selectedNationality)}
        canWrite={canWrite}
        canDelete={canDelete}
        isAccountant={isAccountant}
        onViewDetail={handleOpenDetail}
        onEdit={handleOpenEdit}
        onDelete={deleteGuest}
      />

      <GuestDetailDrawer
        open={isDrawerOpen}
        isXs={screens.xs}
        isLoading={isDetailLoading}
        guestDetail={guestDetail}
        canWrite={canWrite}
        isAccountant={isAccountant}
        onClose={handleCloseDrawer}
        onEdit={handleEditFromDrawer}
      />

      <GuestFormModal
        open={isModalOpen}
        editingGuest={editingGuest}
        form={form}
        submitting={isSubmitting}
        onSubmit={handleSubmit}
        onCancel={handleCloseModal}
      />
    </div>
  );
};
