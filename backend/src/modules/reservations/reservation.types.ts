import type { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import type { RoleCode } from '../../shared/types/roles.js';
import type {
  createReservationBody,
  availabilityQuery,
  reservationListQuery,
  cancelReservationBody,
  extendPreviewQuery,
  extendReservationBody,
  amendPreviewBody,
  amendReservationBody,
} from './reservation.schema.js';
import type { PrismaReservationRepository } from './reservation.repository.js';

export type CreateReservationInput = z.infer<typeof createReservationBody>;
export type AvailabilityQuery = z.infer<typeof availabilityQuery>;
export type ReservationQuery = z.infer<typeof reservationListQuery>;
export type CancelReservationInput = z.infer<typeof cancelReservationBody>;
export type NoShowReservationInput = z.infer<typeof cancelReservationBody>;
export type ExtendPreviewQuery = z.infer<typeof extendPreviewQuery>;
export type ExtendReservationInput = z.infer<typeof extendReservationBody>;
export type AmendPreviewInput = z.infer<typeof amendPreviewBody>;
export type AmendReservationInput = z.infer<typeof amendReservationBody>;
export type ReservationScope = { hotelId: bigint; actorId: bigint; role: RoleCode };
export const reservationPermissions = {
  read: ['ADMIN', 'MANAGER', 'RECEPTIONIST', 'ACCOUNTANT'],
  write: ['ADMIN', 'MANAGER', 'RECEPTIONIST'],
  availability: ['ADMIN', 'MANAGER', 'RECEPTIONIST'],
} as const;
export type ReservationRepository = Pick<
  PrismaReservationRepository,
  keyof PrismaReservationRepository
>;
export type ReservationOperations = Omit<
  ReservationRepository,
  'withHotelLock' | 'snapshot' | 'list'
>;
export type PricedRoom = {
  roomTypeId: bigint;
  adults: number;
  children: number;
  nights: { stayDate: Date; nightlyRate: Prisma.Decimal }[];
};
export type ReservationWrite = {
  guestId: bigint;
  checkInDate: Date;
  checkOutDate: Date;
  bookingSource: string;
  notes: string | null;
  totalAmount: Prisma.Decimal;
  rooms: PricedRoom[];
};
export type ApplyExtensionWrite = {
  reservationId: bigint;
  folioId: bigint;
  newCheckOutDate: Date;
  newTotalAmount: Prisma.Decimal;
  nights: {
    reservationRoomId: bigint;
    stayDate: Date;
    nightlyRate: Prisma.Decimal;
    folioAmount: Prisma.Decimal;
  }[];
  reason: string;
  changes: Prisma.InputJsonObject;
};
export type ApplyAmendmentWrite = {
  reservationId: bigint;
  folioId: bigint | null;
  checkInDate: Date;
  checkOutDate: Date;
  bookingSource: string;
  notes: string | null;
  totalAmount: Prisma.Decimal;
  supersededRoomIds: bigint[];
  supersededNights: {
    nightId: bigint;
    folioItemId: bigint | null;
    creditAmount: Prisma.Decimal | null;
    description: string;
  }[];
  keptRoomUpdates: {
    reservationRoomId: bigint;
    adults: number;
    children: number;
  }[];
  addedNightsToExistingRooms: {
    reservationRoomId: bigint;
    stayDate: Date;
    nightlyRate: Prisma.Decimal;
    folioAmount: Prisma.Decimal;
  }[];
  newRooms: (PricedRoom & { folioAmounts: Prisma.Decimal[] })[];
  cancelPendingQr: boolean;
  reason: string;
  changes: Prisma.InputJsonObject;
};
