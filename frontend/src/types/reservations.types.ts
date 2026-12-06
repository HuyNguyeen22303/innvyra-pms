export type ReservationStatus =
  | 'CONFIRMED'
  | 'CANCELLED'
  | 'CHECKED_IN'
  | 'CHECKED_OUT'
  | 'NO_SHOW'
  | 'PARTIALLY_CHECKED_IN';

export type BookingSource =
  | 'DIRECT'
  | 'PHONE'
  | 'EMAIL'
  | 'WALK_IN'
  | 'AGENT'
  | 'OTHER';

export interface RoomAvailabilityItem {
  roomTypeId: string;
  roomTypeName: string;
  availableRooms: number;
  basePrice: string;
  estimatedTotalPerRoom: string;
  currency: string;
}

export interface ReservationSummaryItem {
  id: string;
  confirmationCode: string;
  bookerGuest: {
    id: string;
    fullName: string;
  };
  checkInDate: string;
  checkOutDate: string;
  totalNights: number;
  totalRooms: number;
  status: ReservationStatus;
  bookingSource: BookingSource;
  totalAmount: string;
  currency: string;
  createdAt: string;
}

export type ReservationAuditAction = 'AMENDED' | 'EXTENDED';

export interface ReservationAuditLogItem {
  id: string;
  action: ReservationAuditAction;
  actor: {
    id: string;
    fullName: string;
  };
  createdAt: string;
  changes: Record<string, unknown>;
  reason?: string;
}

export interface ReservationDetailItem extends ReservationSummaryItem {
  folioId?: string | null;
  initialPaymentId?: string | null;
  auditLogs?: ReservationAuditLogItem[];
  createdBy: {
    id: string;
    fullName: string;
  };
  updatedAt: string;
  notes?: string | null;
  cancellation?: {
    cancelledAt: string;
    cancelledBy: {
      id: string;
      fullName: string;
    } | null;
    reason?: string | null;
  } | null;
  rooms: Array<{
    id: string;
    roomType: {
      id: string;
      code: string;
      name: string;
    };
    roomId: string | null;
    stay: {
      id: string;
      status: string;
    } | null;
    adults: number;
    children: number;
    nights: Array<{
      stayDate: string;
      nightlyRate: string;
    }>;
  }>;
}

export interface CreateReservationDto {
  initialDeposit?: InitialDepositDto;
  guestId: string;
  checkInDate: string;
  checkOutDate: string;
  rooms: Array<{
    roomTypeId: string;
    quantity: number;
    adults: number;
    children?: number;
  }>;
  bookingSource?: BookingSource;
  notes?: string | null;
}

export interface InitialDepositDto {
  amount: string;
  paymentMethod: 'CASH' | 'BANK_TRANSFER';
  referenceNumber?: string | null;
  confirmedReceived: true;
}

export interface CancelReservationDto {
  reason: string;
}

export interface NoShowReservationDto {
  reason: string;
}

export interface AvailabilityQueryParams {
  checkInDate: string;
  checkOutDate: string;
  adults?: number;
  children?: number;
  roomTypeId?: string;
}

export interface ReservationFilterParams {
  eligibleForService?: true;
  lookup?: string;
  page?: number;
  limit?: number;
  search?: string;
  guestId?: string;
  guestSearch?: string;
  status?: ReservationStatus;
  checkInDate?: string;
  checkOutDate?: string;
  bookingSource?: BookingSource;
  sortBy?: 'createdAt' | 'checkInDate' | 'checkOutDate' | 'totalAmount' | 'confirmationCode';
  sortOrder?: 'asc' | 'desc';
}

export interface ExtendPreviewResponse {
  eligible: boolean;
  blockingCode: string | null;
  blockingMessage: string | null;
  checkInDate: string;
  oldCheckOutDate: string;
  newCheckOutDate: string;
  addedNights: number;
  oldTotalAmount: string;
  addedAmount: string;
  newTotalAmount: string;
  currentOutstanding: string;
  projectedOutstanding: string;
  roomChecks: Array<{
    reservationRoomId: string;
    roomId: string | null;
    roomNumber: string | null;
    roomTypeName: string;
    eligible: boolean;
    code: string | null;
    message: string | null;
  }>;
  nightlyBreakdown: Array<{
    reservationRoomId: string;
    roomNumber: string | null;
    roomTypeName: string;
    stayDate: string;
    nightlyRate: string;
  }>;
}

export interface ExtendReservationDto {
  newCheckOutDate: string;
  reason: string;
}

export type ExtendReservationResult = ReservationDetailItem & {
  folioId: string;
  addedNights: number;
  addedAmount: string;
};

export interface AmendRoomLineDto {
  roomTypeId: string;
  quantity: number;
  adults: number;
  children: number;
}

export interface AmendPreviewDto {
  checkInDate: string;
  checkOutDate: string;
  rooms: AmendRoomLineDto[];
  bookingSource: BookingSource;
  notes?: string | null;
}

export interface AmendReservationDto extends AmendPreviewDto {
  reason: string;
}

export interface AmendPreviewResponse {
  eligible: boolean;
  blockingCode: string | null;
  blockingMessage: string | null;
  requiresManagerApproval: boolean;
  before: {
    checkInDate: string;
    checkOutDate: string;
    totalNights: number;
    totalRooms: number;
    totalAmount: string;
  };
  after: {
    checkInDate: string;
    checkOutDate: string;
    totalNights: number;
    totalRooms: number;
    totalAmount: string;
  };
  priceDelta: string;
  folioImpact: {
    hasFolio: boolean;
    currentNetCharges: string;
    currentNetPaid: string;
    currentOutstanding: string;
    projectedNetCharges: string;
    projectedOutstanding: string;
    refundDue: string;
  };
  pendingQrWillCancel: number;
  availabilityByType: Array<{
    roomTypeId: string;
    roomTypeName: string;
    requestedQuantity: number;
    availableRooms: number;
  }>;
}

export type AmendReservationResult = ReservationDetailItem & {
  folioId: string | null;
  cancelledQrCount: number;
};
