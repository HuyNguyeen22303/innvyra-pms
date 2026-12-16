import React, { useCallback, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Col,
  Grid,
  Row,
  Select,
  Space,
  Spin,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import {
  DollarOutlined,
  FormOutlined,
  LeftOutlined,
  LockOutlined,
  ReloadOutlined,
  UnlockOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { PaymentQrModal } from '../../../components/payments/PaymentQrModal.tsx';
import type { PaymentRecord } from '../../../types/billing.types.ts';
import type { ReservationSummaryItem } from '../../../types/reservations.types.ts';
import { formatVndCurrency as formatVND } from '../../../utils/currency.ts';
import {
  formatFolioMoney,
  refundableAmount,
} from '../../../utils/folioSettlement.ts';
import { useStaffDirectory } from '../../../utils/staffDirectory.ts';
import { useFolioMutations } from '../hooks/useFolioMutations.ts';
import { useFolioDetailQueries } from '../hooks/useFolioQueries.ts';
import { CloseFolioModal } from './CloseFolioModal.tsx';
import { FolioAdjustmentModal } from './FolioAdjustmentModal.tsx';
import { FolioLedgerTabs } from './FolioLedgerTabs.tsx';
import { FolioRefundModal } from './FolioRefundModal.tsx';
import { ReceiptModal } from './ReceiptModal.tsx';
import { RecordPaymentModal } from './RecordPaymentModal.tsx';
import { TerminalSettlementModal } from './TerminalSettlementModal.tsx';

const { Text } = Typography;

export interface FolioDetailViewProps {
  selectedReservationId: string;
  reservationList: ReservationSummaryItem[];
  canOpenOrPay: boolean;
  canSettleOrAdjust: boolean;
  onBackToList: () => void;
  onSwitchReservation: (reservationId: string) => void;
}

export const FolioDetailView: React.FC<FolioDetailViewProps> = React.memo(
  ({
    selectedReservationId,
    reservationList,
    canOpenOrPay,
    canSettleOrAdjust,
    onBackToList,
    onSwitchReservation,
  }) => {
    const screens = Grid.useBreakpoint();
    const queryClient = useQueryClient();
    const { getStaff } = useStaffDirectory();

    const [activeLedgerTab, setActiveLedgerTab] = useState<string>('items');
    const [itemsPage, setItemsPage] = useState<number>(1);
    const [paymentsPage, setPaymentsPage] = useState<number>(1);

    const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
    const [isQrModalOpen, setIsQrModalOpen] = useState(false);
    const [qrDefaults, setQrDefaults] = useState<{
      amount: string;
      paymentType: 'DEPOSIT' | 'PAYMENT';
    } | null>(null);
    const [isAdjustmentModalOpen, setIsAdjustmentModalOpen] = useState(false);
    const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
    const [isCloseFolioModalOpen, setIsCloseFolioModalOpen] = useState(false);
    const [isSettlementModalOpen, setIsSettlementModalOpen] = useState(false);

    const [selectedPaymentForReceipt, setSelectedPaymentForReceipt] =
      useState<PaymentRecord | null>(null);
    const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
    const [targetPaymentForRefund, setTargetPaymentForRefund] =
      useState<PaymentRecord | null>(null);

    const {
      reservationDetail,
      folio,
      isFolioLoading,
      isFolioNotFound,
      refetchFolio,
      folioItems,
      itemsTotal,
      isItemsLoading,
      paymentList,
      paymentsTotal,
      isPaymentsLoading,
      getPhysicalRoomNumber,
    } = useFolioDetailQueries(selectedReservationId, itemsPage, paymentsPage);

    const isTerminalReservation = ['CANCELLED', 'NO_SHOW'].includes(
      reservationDetail?.status ?? '',
    );
    const staysFinished = Boolean(
      reservationDetail?.rooms.every(
        (room) => !room.stay || room.stay.status === 'CHECKED_OUT',
      ),
    );
    const canCloseReservation = isTerminalReservation
      ? staysFinished
      : reservationDetail?.status === 'CHECKED_OUT' &&
        reservationDetail.rooms.every(
          (room) => room.stay?.status === 'CHECKED_OUT',
        );

    const {
      refreshFinancialReports,
      openFolioMutation,
      paymentMutation,
      adjustmentMutation,
      refundMutation,
      closeFolioMutation,
    } = useFolioMutations({
      folio,
      selectedReservationId,
      onPaymentSuccess: () => setIsPaymentModalOpen(false),
      onAdjustmentSuccess: () => setIsAdjustmentModalOpen(false),
      onRefundSuccess: () => {
        setIsRefundModalOpen(false);
        setTargetPaymentForRefund(null);
      },
      onCloseFolioSuccess: () => setIsCloseFolioModalOpen(false),
    });

    const getAvailableRefund = useCallback(
      (payment: PaymentRecord) =>
        refundableAmount(
          payment.refundableAmount ?? payment.amount,
          folio?.netPaid ?? '0',
          isTerminalReservation
            ? (folio?.outstandingBalance ?? '0')
            : undefined,
        ),
      [folio?.netPaid, folio?.outstandingBalance, isTerminalReservation],
    );

    const handlePrintReceipt = useCallback((payment: PaymentRecord) => {
      setSelectedPaymentForReceipt(payment);
      setIsReceiptModalOpen(true);
    }, []);

    const handleOpenRefund = useCallback((payment: PaymentRecord) => {
      setTargetPaymentForRefund(payment);
      setIsRefundModalOpen(true);
    }, []);

    const reservationSelectOptions = useMemo(() => {
      const list = reservationList.map((r) => ({
        value: String(r.id),
        label: `Đơn #${r.id} - ${r.bookerGuest?.fullName || 'Khách'} (${r.status} - ${r.totalRooms || 1} phòng)`,
      }));
      if (
        selectedReservationId &&
        reservationDetail &&
        !list.some((item) => item.value === String(selectedReservationId))
      ) {
        list.unshift({
          value: String(selectedReservationId),
          label: `Đơn #${selectedReservationId} - ${reservationDetail.bookerGuest?.fullName || 'Khách'} (${reservationDetail.status} - ${reservationDetail.rooms?.length || 1} phòng)`,
        });
      }
      return list;
    }, [reservationList, selectedReservationId, reservationDetail]);

    const outstandingNum = folio ? parseFloat(folio.outstandingBalance) : 0;

    return (
      <div>
        <Card size="small" style={{ marginBottom: 16, borderRadius: 8 }}>
          <Row gutter={[16, 16]} align="middle" justify="space-between">
            <Col xs={24} md={16}>
              <Space wrap size={10}>
                {canOpenOrPay && (
                  <Button
                    onClick={() => {
                      setQrDefaults(null);
                      setIsQrModalOpen(true);
                    }}
                  >
                    Nhận chuyển khoản QR
                  </Button>
                )}
                <Button icon={<LeftOutlined />} onClick={onBackToList}>
                  ← Quay lại danh sách đơn
                </Button>
                <Text type="secondary">|</Text>
                <Text strong>Đang xem Folio:</Text>
                <Tag color="#1b4d3e" style={{ fontSize: 13, fontWeight: 600 }}>
                  {folio
                    ? `Folio #${folio.id} (Đơn #${selectedReservationId})`
                    : `Đơn #${selectedReservationId}`}
                </Tag>
                <Select
                  showSearch
                  placeholder="Chuyển nhanh sang đơn khác..."
                  style={{ width: screens.xs ? '100%' : 320 }}
                  value={selectedReservationId}
                  onChange={onSwitchReservation}
                  filterOption={(input, option) =>
                    String(option?.label ?? '')
                      .toLowerCase()
                      .includes(input.toLowerCase())
                  }
                  options={reservationSelectOptions}
                />
              </Space>
            </Col>
            <Col
              xs={24}
              md={8}
              style={{ textAlign: screens.xs ? 'left' : 'right' }}
            >
              <Button icon={<ReloadOutlined />} onClick={() => void refetchFolio()}>
                Cập nhật số liệu Folio
              </Button>
            </Col>
          </Row>
        </Card>

        {isFolioLoading ? (
          <div style={{ textAlign: 'center', padding: '80px 0' }}>
            <Spin size="large" />
            <div style={{ marginTop: 12, color: '#8c8c8c' }}>
              Đang tải thông tin Sổ công nợ Folio...
            </div>
          </div>
        ) : isFolioNotFound ? (
          <Card
            style={{
              borderRadius: 8,
              textAlign: 'center',
              padding: '50px 20px',
            }}
          >
            <Alert
              type="warning"
              showIcon
              title="Chưa mở Sổ công nợ Folio cho Đơn đặt phòng này"
              description={
                isTerminalReservation
                  ? 'Mở folio để đối soát phí hủy/không đến và tiền thực tế. Tổng phí cuối cùng cần người có quyền quyết toán xác nhận.'
                  : 'Mở folio để ghi nhận tiền phòng theo đặt phòng, nhận tiền đặt cọc và theo dõi thanh toán.'
              }
              style={{
                maxWidth: 700,
                margin: '0 auto 24px auto',
                textAlign: 'left',
              }}
            />
            <Space size={16}>
              {canOpenOrPay && (
                <Button
                  type="primary"
                  size="large"
                  icon={<UnlockOutlined />}
                  style={{ background: '#1b4d3e', borderColor: '#1b4d3e' }}
                  loading={openFolioMutation.isPending}
                  onClick={() => openFolioMutation.mutate(selectedReservationId)}
                >
                  Mở Sổ Folio
                </Button>
              )}
            </Space>
          </Card>
        ) : folio ? (
          <div>
            {isTerminalReservation && folio.status === 'OPEN' && (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                title="Đơn đã hủy / Khách không đến — cần đối soát folio"
                description={
                  Number(folio.outstandingBalance) < 0
                    ? `Cần hoàn khách ${formatFolioMoney(folio.outstandingBalance.replace('-', ''))}. Chọn tab thanh toán để ghi nhận hoàn từ từng phiếu thu, sau đó đóng folio.`
                    : canSettleOrAdjust
                      ? 'Kiểm tra tổng phí cuối cùng và tiền đã thu trước khi thu thêm hoặc đóng folio.'
                      : 'Quản lý hoặc kế toán xác nhận tổng phí và hoàn tiền; lễ tân có thể ghi nhận khoản thực thu theo quyền.'
                }
                action={
                  canSettleOrAdjust && (
                    <Button onClick={() => setIsSettlementModalOpen(true)}>
                      Quyết toán đơn hủy / Không đến
                    </Button>
                  )
                }
              />
            )}

            <Card
              size="small"
              style={{
                marginBottom: 16,
                borderRadius: 8,
                boxShadow: '0 2px 6px rgba(0,0,0,0.05)',
                borderTop: '3px solid #1b4d3e',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 12,
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 12,
                }}
              >
                <Space size={10} wrap>
                  <Tag
                    color="#1b4d3e"
                    style={{
                      fontSize: 15,
                      fontWeight: 700,
                      padding: '3px 10px',
                    }}
                  >
                    FOLIO #{folio.id}
                  </Tag>
                  <Text strong style={{ fontSize: 14 }}>
                    Đơn đặt phòng #{folio.reservationId}
                  </Text>
                  {reservationDetail?.bookerGuest && (
                    <Text type="secondary" style={{ fontSize: 13 }}>
                      Khách:{' '}
                      <Text strong>
                        {reservationDetail.bookerGuest.fullName}
                      </Text>
                    </Text>
                  )}
                  <Tag
                    color={folio.status === 'OPEN' ? 'success' : 'default'}
                    style={{ fontWeight: 600 }}
                  >
                    {folio.status === 'OPEN' ? 'ĐANG MỞ' : 'ĐÃ QUYẾT TOÁN'}
                  </Tag>
                </Space>

                <div style={{ fontSize: 12, color: '#8c8c8c' }}>
                  Mở: {dayjs(folio.openedAt).format('DD/MM/YYYY HH:mm')}
                  {folio.closedAt &&
                    ` | Đóng: ${dayjs(folio.closedAt).format('DD/MM/YYYY HH:mm')}`}
                </div>
              </div>

              {folio.status === 'CLOSED' && (
                <Alert
                  type="success"
                  showIcon
                  icon={
                    <LockOutlined style={{ fontSize: 18, color: '#389e0d' }} />
                  }
                  style={{
                    marginBottom: 16,
                    border: '1px solid #b7eb8f',
                    background: '#f6ffed',
                  }}
                  title={
                    <Text strong style={{ color: '#237804', fontSize: 14 }}>
                      SỔ CÔNG NỢ ĐÃ ĐƯỢC QUYẾT TOÁN & KHÓA SỔ HOÀN TẤT
                    </Text>
                  }
                  description={
                    <div
                      style={{ fontSize: 13, marginTop: 4, color: '#262626' }}
                    >
                      <div>
                        • <strong>Thời điểm đóng sổ:</strong>{' '}
                        <Text style={{ color: '#092b00', fontWeight: 600 }}>
                          {folio.closedAt
                            ? dayjs(folio.closedAt).format(
                                'HH:mm ngày DD/MM/YYYY',
                              )
                            : '—'}
                        </Text>{' '}
                        <span style={{ color: '#8c8c8c' }}>
                          (Kỳ ghi nợ:{' '}
                          {dayjs(folio.openedAt).format('DD/MM/YYYY HH:mm')} ➔{' '}
                          {dayjs(folio.closedAt || folio.updatedAt).format(
                            'DD/MM/YYYY HH:mm',
                          )}
                          )
                        </span>
                      </div>
                      {paymentList.length > 0 && (
                        <div style={{ marginTop: 3 }}>
                          • <strong>Giao dịch thanh toán chốt gần nhất:</strong>{' '}
                          <span>
                            {paymentList[0].paymentType} (
                            {formatVND(paymentList[0].amount)}) thực hiện bởi{' '}
                            <strong>
                              {getStaff(paymentList[0].processedBy).fullName} (
                              {getStaff(paymentList[0].processedBy).roleTitle})
                            </strong>{' '}
                            lúc{' '}
                            {dayjs(paymentList[0].processedAt).format(
                              'HH:mm ngày DD/MM/YYYY',
                            )}
                          </span>
                        </div>
                      )}
                      <div style={{ marginTop: 3, color: '#595959' }}>
                        • <strong>Tình trạng:</strong> Số dư công nợ đã cân bằng
                        (0 ₫). Toàn bộ quyền ghi nhận phí dịch vụ, thanh toán và
                        điều chỉnh đã được khóa an toàn.
                      </div>
                    </div>
                  }
                />
              )}

              <Row gutter={[12, 12]} className="pms-kpi-row">
                <Col xs={12} sm={6}>
                  <div
                    style={{
                      padding: 12,
                      background: '#fafafa',
                      borderRadius: 6,
                      border: '1px solid #f0f0f0',
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                  >
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Tổng phát sinh
                    </Text>
                    <div
                      style={{
                        fontSize: 18,
                        fontWeight: 700,
                        color: '#cf1322',
                        marginTop: 4,
                      }}
                    >
                      {formatVND(folio.totalCharges)}
                    </div>
                    <div
                      style={{ fontSize: 11, color: '#8c8c8c', marginTop: 4 }}
                    >
                      Tiền phòng + Dịch vụ
                    </div>
                  </div>
                </Col>
                <Col xs={12} sm={6}>
                  <div
                    style={{
                      padding: 12,
                      background: '#fafafa',
                      borderRadius: 6,
                      border: '1px solid #f0f0f0',
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                  >
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Tổng giảm trừ
                    </Text>
                    <div
                      style={{
                        fontSize: 18,
                        fontWeight: 700,
                        color: '#52c41a',
                        marginTop: 4,
                      }}
                    >
                      {formatVND(folio.totalCredits)}
                    </div>
                    <div
                      style={{ fontSize: 11, color: '#8c8c8c', marginTop: 4 }}
                    >
                      Chiết khấu / Điều chỉnh
                    </div>
                  </div>
                </Col>
                <Col xs={12} sm={6}>
                  <div
                    style={{
                      padding: 12,
                      background: '#fafafa',
                      borderRadius: 6,
                      border: '1px solid #f0f0f0',
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                  >
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Đã thực thu
                    </Text>
                    <div
                      style={{
                        fontSize: 18,
                        fontWeight: 700,
                        color: '#1677ff',
                        marginTop: 4,
                      }}
                    >
                      {formatVND(folio.netPaid)}
                    </div>
                    <div
                      style={{ fontSize: 11, color: '#8c8c8c', marginTop: 4 }}
                    >
                      Cọc: {formatVND(folio.totalDeposits)} | Thu:{' '}
                      {formatVND(folio.totalPayments)}
                    </div>
                  </div>
                </Col>
                <Col xs={12} sm={6}>
                  <div
                    style={{
                      padding: 12,
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      background:
                        outstandingNum > 0
                          ? '#fff7e6'
                          : outstandingNum === 0
                            ? '#f6ffed'
                            : '#f9f0ff',
                      borderRadius: 6,
                      border: `1px solid ${
                        outstandingNum > 0
                          ? '#ffd591'
                          : outstandingNum === 0
                            ? '#b7eb8f'
                            : '#d3adf7'
                      }`,
                    }}
                  >
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Số dư còn phải thu
                    </Text>
                    <div
                      style={{
                        fontSize: 18,
                        fontWeight: 700,
                        color:
                          outstandingNum > 0
                            ? '#d46b08'
                            : outstandingNum === 0
                              ? '#389e0d'
                              : '#531dab',
                        marginTop: 4,
                      }}
                    >
                      {formatVND(folio.outstandingBalance)}
                    </div>
                    <div
                      style={{ fontSize: 11, color: '#595959', marginTop: 4 }}
                    >
                      {outstandingNum > 0
                        ? 'Chưa thanh toán hết'
                        : outstandingNum === 0
                          ? 'Đã cân bằng (0 ₫)'
                          : 'Dư tiền cần hoàn'}
                    </div>
                  </div>
                </Col>
              </Row>

              <div
                style={{
                  marginTop: 14,
                  paddingTop: 12,
                  borderTop: '1px solid #f0f0f0',
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <Space wrap size={10}>
                  {canOpenOrPay && folio.status === 'OPEN' && (
                    <Button
                      type="primary"
                      icon={<DollarOutlined />}
                      style={{ background: '#1b4d3e', borderColor: '#1b4d3e' }}
                      disabled={Number(folio.outstandingBalance) <= 0}
                      onClick={() => setIsPaymentModalOpen(true)}
                    >
                      {isTerminalReservation
                        ? 'Thu tiền còn thiếu'
                        : 'Thu tiền / Đặt cọc'}
                    </Button>
                  )}

                  {canSettleOrAdjust && folio.status === 'OPEN' && (
                    <Button
                      icon={<FormOutlined />}
                      onClick={() => setIsAdjustmentModalOpen(true)}
                    >
                      Điều chỉnh nợ / có
                    </Button>
                  )}
                </Space>

                <Space wrap size={10}>
                  {canSettleOrAdjust && folio.status === 'OPEN' && (
                    <Tooltip
                      title={
                        !canCloseReservation
                          ? 'Đơn phải đã checkout, hủy hoặc không đến và hết lượt lưu trú đang hoạt động'
                          : outstandingNum !== 0
                            ? 'Chỉ đóng khi số dư bằng 0 sau khi xử lý các khoản thu/hoàn'
                            : 'Quyết toán và đóng Sổ công nợ Folio'
                      }
                    >
                      <Button
                        danger
                        icon={<LockOutlined />}
                        disabled={!canCloseReservation || outstandingNum !== 0}
                        onClick={() => setIsCloseFolioModalOpen(true)}
                      >
                        Đóng Sổ Folio
                      </Button>
                    </Tooltip>
                  )}
                </Space>
              </div>
            </Card>

            <FolioLedgerTabs
              folio={folio}
              activeTab={activeLedgerTab}
              onTabChange={setActiveLedgerTab}
              canSettleOrAdjust={canSettleOrAdjust}
              folioItems={folioItems}
              itemsTotal={itemsTotal}
              itemsPage={itemsPage}
              isItemsLoading={isItemsLoading}
              onItemsPageChange={setItemsPage}
              paymentList={paymentList}
              paymentsTotal={paymentsTotal}
              paymentsPage={paymentsPage}
              isPaymentsLoading={isPaymentsLoading}
              onPaymentsPageChange={setPaymentsPage}
              getAvailableRefund={getAvailableRefund}
              onPrintReceipt={handlePrintReceipt}
              onOpenRefund={handleOpenRefund}
            />
          </div>
        ) : null}

        {isQrModalOpen && (
          <PaymentQrModal
            key={selectedReservationId}
            reservationId={selectedReservationId}
            initialType={qrDefaults?.paymentType ?? 'PAYMENT'}
            initialAmount={qrDefaults?.amount ?? folio?.outstandingBalance}
            autoCreate={Boolean(qrDefaults)}
            allowDeposit={!isTerminalReservation}
            onClose={() => setIsQrModalOpen(false)}
          />
        )}

        <RecordPaymentModal
          open={isPaymentModalOpen}
          outstandingBalance={folio?.outstandingBalance}
          isTerminalReservation={isTerminalReservation}
          confirmLoading={paymentMutation.isPending}
          onCancel={() => setIsPaymentModalOpen(false)}
          onSubmit={(dto) => {
            if (!folio) return;
            paymentMutation.mutate({ folioId: folio.id, dto });
          }}
          onSwitchToQr={(defaults) => {
            setQrDefaults(defaults);
            setIsPaymentModalOpen(false);
            setIsQrModalOpen(true);
          }}
        />

        <FolioAdjustmentModal
          open={isAdjustmentModalOpen}
          outstandingBalance={folio?.outstandingBalance}
          folioItems={folioItems}
          confirmLoading={adjustmentMutation.isPending}
          onCancel={() => setIsAdjustmentModalOpen(false)}
          onSubmit={(dto) => {
            if (!folio) return;
            adjustmentMutation.mutate({ folioId: folio.id, dto });
          }}
        />

        <FolioRefundModal
          open={isRefundModalOpen}
          targetPayment={targetPaymentForRefund}
          maxRefundAmount={
            targetPaymentForRefund
              ? getAvailableRefund(targetPaymentForRefund)
              : '0.00'
          }
          isTerminalReservation={isTerminalReservation}
          confirmLoading={refundMutation.isPending}
          onCancel={() => {
            setIsRefundModalOpen(false);
            setTargetPaymentForRefund(null);
          }}
          onSubmit={(paymentId, dto) =>
            refundMutation.mutate({ paymentId, dto })
          }
        />

        <CloseFolioModal
          open={isCloseFolioModalOpen}
          folioId={folio?.id}
          confirmLoading={closeFolioMutation.isPending}
          onCancel={() => setIsCloseFolioModalOpen(false)}
          onConfirm={() => {
            if (folio) closeFolioMutation.mutate(folio.id);
          }}
        />

        {folio && (
          <TerminalSettlementModal
            key={folio.id}
            folioId={folio.id}
            open={
              isSettlementModalOpen &&
              isTerminalReservation &&
              folio.status === 'OPEN'
            }
            onCancel={() => setIsSettlementModalOpen(false)}
            onSettled={(settled) => {
              setIsSettlementModalOpen(false);
              const response = {
                success: true,
                message: 'Đã quyết toán',
                data: settled,
              };
              queryClient.setQueryData(
                ['billing-folio', settled.reservationId],
                response,
              );
              void queryClient.invalidateQueries({
                queryKey: ['billing-folio-summaries'],
              });
              void queryClient.invalidateQueries({
                queryKey: ['billing-folio-items', settled.id],
              });
              refreshFinancialReports();
              setActiveLedgerTab(
                settled.outstandingBalance.startsWith('-')
                  ? 'payments'
                  : 'items',
              );
            }}
          />
        )}

        <ReceiptModal
          open={isReceiptModalOpen}
          onClose={() => {
            setIsReceiptModalOpen(false);
            setSelectedPaymentForReceipt(null);
          }}
          payment={selectedPaymentForReceipt}
          folio={folio}
          guestName={reservationDetail?.bookerGuest?.fullName}
          roomNumber={
            reservationDetail?.rooms?.[0]?.roomId
              ? `#${getPhysicalRoomNumber(reservationDetail.rooms[0].roomId)}`
              : reservationDetail?.rooms?.[0]?.roomType?.name
          }
        />
      </div>
    );
  },
);
