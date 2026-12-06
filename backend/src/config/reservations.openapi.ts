import { BOOKING_SOURCES } from '../modules/reservations/reservation.schema.js';
import { ReservationStatus } from '../generated/prisma/enums.js';
import { reservationPermissions } from '../modules/reservations/reservation.types.js';

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: object, example?: object) => ({
  'application/json': { schema, ...(example ? { example } : {}) },
});
const id = {
  type: 'string',
  pattern: '^[1-9][0-9]{0,19}$',
  example: '12',
  description: 'Unsigned BIGINT as decimal string',
};
const date = { type: 'string', format: 'date', example: '2026-10-20' };
const money = { type: 'string', pattern: '^\\d+\\.\\d{2}$', example: '900000.00' };
const timestamp = { type: 'string', format: 'date-time' };
const identity = {
  type: 'object',
  required: ['id', 'fullName'],
  properties: { id, fullName: { type: 'string' } },
};
const status = { type: 'string', enum: Object.values(ReservationStatus) };
const source = { type: 'string', enum: [...BOOKING_SOURCES], default: 'DIRECT' };
const roomInput = {
  type: 'object',
  additionalProperties: false,
  required: ['roomTypeId', 'quantity', 'adults'],
  properties: {
    roomTypeId: id,
    quantity: { type: 'integer', minimum: 1, maximum: 100 },
    adults: { type: 'integer', minimum: 1, maximum: 65535 },
    children: { type: 'integer', minimum: 0, maximum: 65535, default: 0 },
  },
};
const summaryFields = {
  id,
  confirmationCode: {
    type: 'string',
    maxLength: 32,
    description:
      'New bookings use INN- plus 12 uppercase hex characters (16 total); legacy codes remain readable.',
  },
  status,
  bookerGuest: identity,
  checkInDate: date,
  checkOutDate: date,
  totalNights: { type: 'integer' },
  totalRooms: { type: 'integer' },
  bookingSource: source,
  totalAmount: money,
  currency: { type: 'string', enum: ['VND'] },
  createdAt: timestamp,
};
const summaryExample = {
  id: '101',
  confirmationCode: 'INN-A7DC158049FA',
  bookerGuest: { id: '12', fullName: 'Synthetic Guest' },
  checkInDate: '2026-10-20',
  checkOutDate: '2026-10-22',
  totalNights: 2,
  totalRooms: 2,
  status: 'CONFIRMED',
  bookingSource: 'DIRECT',
  totalAmount: '3600000.00',
  currency: 'VND',
  createdAt: '2026-10-14T00:00:00.000Z',
};
const detailExample = {
  ...summaryExample,
  createdBy: { id: '1', fullName: 'Receptionist' },
  updatedAt: summaryExample.createdAt,
  notes: null,
  cancellation: null,
  rooms: ['201', '202'].map((roomId) => ({
    id: roomId,
    roomType: { id: '2', code: 'DELUXE', name: 'Deluxe' },
    roomId: null,
    stay: null,
    adults: 2,
    children: 0,
    nights: ['2026-10-20', '2026-10-21'].map((stayDate) => ({
      stayDate,
      nightlyRate: '900000.00',
    })),
  })),
};
const availabilityExample = [
  {
    roomTypeId: '2',
    roomTypeName: 'Deluxe',
    availableRooms: 3,
    basePrice: '900000.00',
    estimatedTotalPerRoom: '1800000.00',
    currency: 'VND',
  },
];
export const reservationSchemas = {
  CreateReservation: {
    type: 'object',
    additionalProperties: false,
    required: ['guestId', 'checkInDate', 'checkOutDate', 'rooms'],
    properties: {
      guestId: id,
      checkInDate: date,
      checkOutDate: date,
      rooms: { type: 'array', minItems: 1, maxItems: 100, items: roomInput },
      bookingSource: source,
      notes: { type: 'string', nullable: true, maxLength: 5000 },
      initialDeposit: {
        type: 'object',
        additionalProperties: false,
        required: ['amount', 'paymentMethod', 'confirmedReceived'],
        properties: {
          amount: {
            type: 'string',
            pattern: '^(0|[1-9][0-9]{0,15})(\\.0{1,2})?$',
            description: 'Positive whole VND, capped by confirmed folio room charges.',
          },
          paymentMethod: { type: 'string', enum: ['CASH', 'BANK_TRANSFER'] },
          referenceNumber: {
            type: 'string',
            nullable: true,
            minLength: 1,
            maxLength: 100,
            description: 'Required for a confirmed bank transfer.',
          },
          confirmedReceived: { type: 'boolean', enum: [true] },
        },
      },
    },
    description:
      'adults/children are PER ROOM. Each roomTypeId must occur once. Total rooms limited by RESERVATION_MAX_ROOMS (default 20). No roomId, hotelId, status, price or creator fields allowed.',
  },
  CancelReservation: {
    type: 'object',
    additionalProperties: false,
    required: ['reason'],
    properties: { reason: { type: 'string', minLength: 1, maxLength: 2000 } },
  },
  ExtendReservation: {
    type: 'object',
    additionalProperties: false,
    required: ['newCheckOutDate', 'reason'],
    properties: {
      newCheckOutDate: date,
      reason: { type: 'string', minLength: 1, maxLength: 2000 },
    },
  },
  AmendPreviewReservation: {
    type: 'object',
    additionalProperties: false,
    required: ['checkInDate', 'checkOutDate', 'rooms'],
    properties: {
      checkInDate: date,
      checkOutDate: date,
      rooms: { type: 'array', minItems: 1, maxItems: 100, items: roomInput },
      bookingSource: source,
      notes: { type: 'string', nullable: true, maxLength: 5000 },
    },
  },
  AmendReservation: {
    type: 'object',
    additionalProperties: false,
    required: ['checkInDate', 'checkOutDate', 'rooms', 'reason'],
    properties: {
      checkInDate: date,
      checkOutDate: date,
      rooms: { type: 'array', minItems: 1, maxItems: 100, items: roomInput },
      bookingSource: source,
      notes: { type: 'string', nullable: true, maxLength: 5000 },
      reason: { type: 'string', minLength: 1, maxLength: 2000 },
    },
  },
  ReservationSummary: {
    type: 'object',
    required: Object.keys(summaryFields),
    properties: summaryFields,
  },
  ReservationDetail: {
    type: 'object',
    required: [...Object.keys(summaryFields), 'createdBy', 'updatedAt', 'rooms', 'cancellation'],
    properties: {
      ...summaryFields,
      folioId: {
        ...id,
        nullable: true,
        description: 'Creation response: folio opened for initialDeposit, otherwise null.',
      },
      initialPaymentId: {
        ...id,
        nullable: true,
        description: 'Creation response: recorded deposit, otherwise null.',
      },
      createdBy: identity,
      updatedAt: timestamp,
      notes: { type: 'string', nullable: true, description: 'Omitted for ACCOUNTANT.' },
      cancellation: {
        type: 'object',
        nullable: true,
        properties: {
          cancelledAt: timestamp,
          cancelledBy: identity,
          reason: { type: 'string', description: 'Omitted for ACCOUNTANT.' },
        },
      },
      rooms: {
        type: 'array',
        items: {
          type: 'object',
          required: ['id', 'roomType', 'roomId', 'adults', 'children', 'nights'],
          properties: {
            id,
            roomType: {
              type: 'object',
              properties: { id, name: { type: 'string' }, code: { type: 'string' } },
            },
            roomId: {
              ...id,
              nullable: true,
              description: 'Current or last physical assignment, managed only by Stay workflows.',
            },
            stay: {
              type: 'object',
              nullable: true,
              properties: {
                id,
                status: { type: 'string', enum: ['CHECKED_IN', 'CHECKED_OUT'] },
                actualCheckinAt: timestamp,
                actualCheckoutAt: { ...timestamp, nullable: true },
              },
            },
            adults: { type: 'integer' },
            children: { type: 'integer' },
            nights: {
              type: 'array',
              items: {
                type: 'object',
                required: ['stayDate', 'nightlyRate'],
                properties: { stayDate: date, nightlyRate: money },
              },
            },
          },
        },
      },
      auditLogs: {
        type: 'array',
        items: {
          type: 'object',
          required: ['id', 'action', 'actor', 'createdAt', 'changes'],
          properties: {
            id,
            action: { type: 'string', enum: ['AMENDED', 'EXTENDED'] },
            actor: identity,
            createdAt: timestamp,
            changes: { type: 'object' },
            reason: { type: 'string', description: 'Omitted for ACCOUNTANT.' },
          },
        },
      },
    },
  },
  ReservationAvailability: {
    type: 'object',
    required: [
      'roomTypeId',
      'roomTypeName',
      'availableRooms',
      'basePrice',
      'estimatedTotalPerRoom',
      'currency',
    ],
    properties: {
      roomTypeId: id,
      roomTypeName: { type: 'string' },
      availableRooms: { type: 'integer', minimum: 0 },
      basePrice: money,
      estimatedTotalPerRoom: money,
      currency: { type: 'string', enum: ['VND'] },
    },
  },
};
const envelope = (data: object) => ({
  type: 'object',
  required: ['success', 'message', 'data'],
  properties: { success: { type: 'boolean', enum: [true] }, message: { type: 'string' }, data },
});
const response = (data: object, example: object) => ({
  description: 'Success',
  content: json(envelope(data), { success: true, message: 'Success', data: example }),
});
const errors = {
  401: {
    description: 'Missing/invalid JWT, expired or revoked session',
    content: json(ref('Error')),
  },
  403: { description: 'Role, filter or CSRF forbidden', content: json(ref('Error')) },
  404: {
    description: 'Scoped hotel, guest, room type or reservation not found',
    content: json(ref('Error')),
  },
  409: {
    description:
      'INSUFFICIENT_AVAILABILITY, ROOM_TYPE_INACTIVE, INVALID_ROOM_PRICE, RESERVATION_CONFLICT or RESERVATION_CANNOT_BE_CANCELLED',
    content: json(ref('Error')),
  },
  422: {
    description:
      'VALIDATION_ERROR, INVALID_DATE_RANGE, RESERVATION_ROOM_LIMIT, RESERVATION_TOTAL_TOO_LARGE or ROOM_CAPACITY_EXCEEDED',
    content: json(ref('Error')),
  },
  500: { description: 'Sanitized internal error', content: json(ref('Error')) },
  503: { description: 'Hotel timezone configuration invalid', content: json(ref('Error')) },
};
const query = (name: string, schema: object, description: string, required = false) => ({
  name,
  in: 'query',
  required,
  schema,
  description,
});
const idParam = { name: 'id', in: 'path', required: true, schema: id };
const csrf = {
  name: 'X-CSRF-Protection',
  in: 'header',
  required: true,
  schema: { type: 'string', enum: ['1'], default: '1' },
};
const operation = (summary: string, roles: readonly string[], description: string) => ({
  tags: ['Reservations'],
  summary,
  description: `Roles: ${roles.join(', ')}. ${description}`,
  security: [{ bearerAuth: [] }],
  'x-required-roles': roles,
});
const read = reservationPermissions.read;
const write = reservationPermissions.write;
export const reservationPaths = {
  '/rooms/availability': {
    get: {
      ...operation(
        'Check room type availability',
        reservationPermissions.availability,
        'Read-only consistent snapshot. Half-open [checkInDate, checkOutDate); minimum remaining capacity across every night. Active room types and ACTIVE physical rooms only; housekeeping readiness is not a future capacity constraint. Dates must start today or later in hotel.timezone; max nights configured by RESERVATION_MAX_NIGHTS (default 30). Creation rechecks inventory and prices. Zero-availability types are returned with availableRooms=0. No maintenance scheduling.',
      ),
      parameters: [
        query('checkInDate', date, 'Hotel-local DATE', true),
        query('checkOutDate', date, 'Exclusive departure date', true),
        query(
          'adults',
          { type: 'integer', minimum: 1, maximum: 65535, default: 1 },
          'Adults per room',
        ),
        query(
          'children',
          { type: 'integer', minimum: 0, maximum: 65535, default: 0 },
          'Children per room',
        ),
        query('roomTypeId', id, 'Optional scoped room type; missing/inactive yields 404/409'),
      ],
      responses: {
        200: response(
          { type: 'array', items: ref('ReservationAvailability') },
          availabilityExample,
        ),
        ...errors,
      },
    },
  },
  '/reservations': {
    get: {
      ...operation(
        'List reservations',
        read,
        'Hotel scoped. search matches confirmation code; guestSearch matches guest name and is forbidden for ACCOUNTANT. Date filters are exact dates. Summary excludes nightly rows, private notes and identity documents. Pagination follows the existing data.items/data.pagination convention.',
      ),
      parameters: [
        query('page', { type: 'integer', minimum: 1, maximum: 1000000, default: 1 }, 'Page'),
        query('limit', { type: 'integer', minimum: 1, maximum: 100, default: 20 }, 'Page size'),
        query('search', { type: 'string', maxLength: 32 }, 'Confirmation code contains'),
        query('guestId', id, 'Booker ID'),
        query(
          'guestSearch',
          { type: 'string', maxLength: 150 },
          'Guest name contains; front desk roles only',
        ),
        query('status', status, 'Reservation status'),
        query('eligibleForService', { type: 'string', enum: ['true'] }, 'Only in-house reservations with a checked-in stay'),
        query('lookup', { type: 'string', minLength: 1, maxLength: 100 }, 'Confirmation code or guest name contains; front desk roles only'),
        query('checkInDate', date, 'Exact check-in date'),
        query('checkOutDate', date, 'Exact check-out date'),
        query('bookingSource', source, 'Booking channel'),
        query(
          'sortBy',
          {
            type: 'string',
            enum: ['createdAt', 'checkInDate', 'checkOutDate', 'totalAmount', 'confirmationCode'],
            default: 'createdAt',
          },
          'Sort field',
        ),
        query(
          'sortOrder',
          { type: 'string', enum: ['asc', 'desc'], default: 'desc' },
          'Sort direction',
        ),
      ],
      responses: {
        200: response(
          {
            type: 'object',
            properties: {
              items: { type: 'array', items: ref('ReservationSummary') },
              pagination: {
                type: 'object',
                properties: {
                  page: { type: 'integer' },
                  limit: { type: 'integer' },
                  total: { type: 'integer' },
                  totalPages: { type: 'integer' },
                },
              },
            },
          },
          { items: [summaryExample], pagination: { page: 1, limit: 20, total: 1, totalPages: 1 } },
        ),
        ...errors,
      },
    },
    post: {
      ...operation(
        'Create a confirmed multi-room reservation',
        write,
        'One hotel-locked transaction validates capacity, snapshots prices and creates the reservation. Optional initialDeposit opens one folio and records actual DEPOSIT in the same transaction; any failure rolls everything back. Without deposit no folio is created. Idempotency-Key is required with initialDeposit and optional for legacy clients without it; same key/payload replays the original result, changed payload conflicts. Amounts use existing whole-VND per-night folio rounding. Tenant and actor come from authentication. No physical assignment, tax or discounts.',
      ),
      parameters: [
        csrf,
        {
          in: 'header',
          name: 'Idempotency-Key',
          required: false,
          description:
            'Required with initialDeposit. Send the same key and payload after timeouts; recommended for every creation.',
          schema: {
            type: 'string',
            minLength: 8,
            maxLength: 128,
            pattern: '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$',
          },
        },
      ],
      requestBody: {
        required: true,
        content: json(ref('CreateReservation'), {
          guestId: '12',
          checkInDate: '2026-10-20',
          checkOutDate: '2026-10-22',
          rooms: [{ roomTypeId: '2', quantity: 2, adults: 2, children: 0 }],
          bookingSource: 'DIRECT',
          notes: 'Quiet rooms preferred',
        }),
      },
      responses: { 201: response(ref('ReservationDetail'), detailExample), ...errors },
    },
  },
  '/reservations/{id}': {
    get: {
      ...operation(
        'Get reservation details and stored nightly prices',
        read,
        'Hotel scoped; foreign IDs return 404. Booker projection is id/fullName only. ACCOUNTANT cannot see private notes or cancellation reason. Stored prices never follow later room type price changes.',
      ),
      parameters: [idParam],
      responses: { 200: response(ref('ReservationDetail'), detailExample), ...errors },
    },
  },
  '/reservations/{id}/cancel': {
    post: {
      ...operation(
        'Cancel a confirmed reservation',
        write,
        'CONFIRMED -> CANCELLED only. Repeating cancellation returns 200 with original audit information retained. PARTIALLY_CHECKED_IN/CHECKED_IN/CHECKED_OUT/NO_SHOW return 409. Inventory is released exactly once in the same transaction. Physical checkout never releases booked nights. Nightly snapshots are retained; refund policy belongs to Payments/Billing. No arbitrary status/date/room PATCH endpoint.',
      ),
      parameters: [idParam, csrf],
      requestBody: {
        required: true,
        content: json(ref('CancelReservation'), { reason: 'Guest changed travel plans' }),
      },
      responses: {
        200: response(
          {
            type: 'object',
            required: ['id', 'status'],
            properties: { id, status: { type: 'string', enum: ['CANCELLED'] } },
          },
          { id: '101', status: 'CANCELLED' },
        ),
        ...errors,
      },
    },
  },
  '/reservations/{id}/no-show': {
    post: {
      ...operation(
        'Mark a confirmed reservation as no-show',
        write,
        'CONFIRMED -> NO_SHOW only, allowed on or after the booked arrival date in hotel.timezone (INVALID_NO_SHOW_DATE before arrival date). Repeating no-show returns 200 with original audit information retained. PARTIALLY_CHECKED_IN/CHECKED_IN/CHECKED_OUT/CANCELLED return 409. Inventory is released exactly once in the same transaction — identical to cancel. Nightly snapshots are retained; refund policy belongs to Payments/Billing. No arbitrary status/date/room PATCH endpoint.',
      ),
      parameters: [idParam, csrf],
      requestBody: {
        required: true,
        content: json(ref('CancelReservation'), { reason: 'Guest did not arrive' }),
      },
      responses: {
        200: response(
          {
            type: 'object',
            required: ['id', 'status'],
            properties: { id, status: { type: 'string', enum: ['NO_SHOW'] } },
          },
          { id: '101', status: 'NO_SHOW' },
        ),
        ...errors,
      },
    },
  },
  '/reservations/{id}/extend-preview': {
    get: {
      ...operation(
        'Preview an in-house stay extension',
        write,
        'Read-only RepeatableRead preview for extending a CHECKED_IN reservation where all rooms remain checked in. Validates category inventory, physical room availability/maintenance blocks, folio status, and computes new nights using current RoomType.basePrice while preserving historical nights.',
      ),
      parameters: [idParam, query('newCheckOutDate', date, 'Target departure date', true)],
      responses: {
        200: response({ type: 'object' }, { eligible: true, addedNights: 2, addedAmount: '1800000.00' }),
        ...errors,
      },
    },
  },
  '/reservations/{id}/extend': {
    post: {
      ...operation(
        'Extend an active stay reservation',
        write,
        'Atomically extends a CHECKED_IN reservation (all rooms active) under the hotel lock with mandatory Idempotency-Key. Supports overstay catch-up when newCheckOutDate > hotelToday. Validates category capacity, physical room assignments and maintenance blocks; posts new ReservationRoomNight and DEBIT ROOM_NIGHT FolioItem rows; writes reservation and billing audit logs.',
      ),
      parameters: [
        idParam,
        csrf,
        {
          in: 'header',
          name: 'Idempotency-Key',
          required: true,
          schema: {
            type: 'string',
            minLength: 8,
            maxLength: 128,
            pattern: '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$',
          },
        },
      ],
      requestBody: {
        required: true,
        content: json(ref('ExtendReservation'), {
          newCheckOutDate: '2026-10-24',
          reason: 'Guest extended stay for 2 nights',
        }),
      },
      responses: { 200: response(ref('ReservationDetail'), detailExample), ...errors },
    },
  },
  '/reservations/{id}/amend-preview': {
    post: {
      ...operation(
        'Preview amending a confirmed reservation',
        write,
        'Read-only RepeatableRead preview for amending a CONFIRMED reservation. Excludes the reservation itself from availability checks, preserves overlapping night rate snapshots, prices added nights/types at current RoomType.basePrice, previews Folio debit/credit deltas, manager approval requirement when refund is due, and pending QR cancellation.',
      ),
      parameters: [idParam, csrf],
      requestBody: {
        required: true,
        content: json(ref('AmendPreviewReservation'), {
          checkInDate: '2026-10-21',
          checkOutDate: '2026-10-24',
          rooms: [{ roomTypeId: '2', quantity: 1, adults: 2, children: 0 }],
          bookingSource: 'DIRECT',
          notes: null,
        }),
      },
      responses: {
        200: response({ type: 'object' }, { eligible: true, priceDelta: '900000.00' }),
        ...errors,
      },
    },
  },
  '/reservations/{id}/amend': {
    post: {
      ...operation(
        'Amend a confirmed reservation',
        write,
        'Atomically amends a CONFIRMED reservation under the hotel lock with mandatory Idempotency-Key. Uses soft-voiding (supersededAt) on replaced rooms/nights, reconciles OPEN Folios with immutable DEBIT/CREDIT entries (ADMIN/MANAGER required when netCharges drops below netPaid), cancels pending QR requests when dates/rooms/total change, and writes audit logs.',
      ),
      parameters: [
        idParam,
        csrf,
        {
          in: 'header',
          name: 'Idempotency-Key',
          required: true,
          schema: {
            type: 'string',
            minLength: 8,
            maxLength: 128,
            pattern: '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$',
          },
        },
      ],
      requestBody: {
        required: true,
        content: json(ref('AmendReservation'), {
          checkInDate: '2026-10-21',
          checkOutDate: '2026-10-24',
          rooms: [{ roomTypeId: '2', quantity: 1, adults: 2, children: 0 }],
          bookingSource: 'DIRECT',
          notes: null,
          reason: 'Guest changed dates',
        }),
      },
      responses: { 200: response(ref('ReservationDetail'), detailExample), ...errors },
    },
  },
};
