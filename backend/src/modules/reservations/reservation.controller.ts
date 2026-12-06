import type { Request, RequestHandler } from 'express';
import { requirePrincipal } from '../../middlewares/authenticate.middleware.js';
import type { ReservationService } from './reservation.service.js';
import type {
  AmendPreviewInput,
  AmendReservationInput,
  AvailabilityQuery,
  CancelReservationInput,
  CreateReservationInput,
  ExtendPreviewQuery,
  ExtendReservationInput,
  NoShowReservationInput,
  ReservationQuery,
  ReservationScope,
} from './reservation.types.js';

const scope = (req: Request): ReservationScope => {
  const { user } = requirePrincipal(req);
  return { hotelId: BigInt(user.hotelId), actorId: BigInt(user.id), role: user.role };
};
export function reservationController(service: ReservationService) {
  const availability: RequestHandler = async (req, res) => {
    const { query } = res.locals.validated as { query: AvailabilityQuery };
    res.json({
      success: true,
      message: 'Availability retrieved; subject to confirmation',
      data: await service.availability.search(scope(req), query),
    });
  };
  const create: RequestHandler = async (req, res) => {
    const { body } = res.locals.validated as { body: CreateReservationInput };
    res.status(201).json({
      success: true,
      message: 'Reservation created successfully',
      data: await service.create(scope(req), body, req.get('Idempotency-Key')),
    });
  };
  const list: RequestHandler = async (req, res) => {
    const { query } = res.locals.validated as { query: ReservationQuery };
    res.json({
      success: true,
      message: 'Reservations retrieved',
      data: await service.list(scope(req), query),
    });
  };
  const detail: RequestHandler = async (req, res) => {
    const { params } = res.locals.validated as { params: { id: string } };
    res.json({
      success: true,
      message: 'Reservation retrieved',
      data: await service.detail(scope(req), BigInt(params.id)),
    });
  };
  const cancel: RequestHandler = async (req, res) => {
    const { params, body } = res.locals.validated as {
      params: { id: string };
      body: CancelReservationInput;
    };
    res.json({
      success: true,
      message: 'Reservation cancelled successfully',
      data: await service.cancel(scope(req), BigInt(params.id), body),
    });
  };
  const noShow: RequestHandler = async (req, res) => {
    const { params, body } = res.locals.validated as {
      params: { id: string };
      body: NoShowReservationInput;
    };
    res.json({
      success: true,
      message: 'Reservation marked as no-show',
      data: await service.noShow(scope(req), BigInt(params.id), body),
    });
  };
  const extendPreview: RequestHandler = async (req, res) => {
    const { params, query } = res.locals.validated as {
      params: { id: string };
      query: ExtendPreviewQuery;
    };
    res.json({
      success: true,
      message: 'Extension preview computed',
      data: await service.extendPreview(scope(req), BigInt(params.id), query),
    });
  };
  const extend: RequestHandler = async (req, res) => {
    const { params, body } = res.locals.validated as {
      params: { id: string };
      body: ExtendReservationInput;
    };
    res.json({
      success: true,
      message: 'Stay extended successfully',
      data: await service.extend(scope(req), BigInt(params.id), body, req.get('Idempotency-Key')),
    });
  };
  const amendPreview: RequestHandler = async (req, res) => {
    const { params, body } = res.locals.validated as {
      params: { id: string };
      body: AmendPreviewInput;
    };
    res.json({
      success: true,
      message: 'Amendment preview computed',
      data: await service.amendPreview(scope(req), BigInt(params.id), body),
    });
  };
  const amend: RequestHandler = async (req, res) => {
    const { params, body } = res.locals.validated as {
      params: { id: string };
      body: AmendReservationInput;
    };
    res.json({
      success: true,
      message: 'Reservation amended successfully',
      data: await service.amend(scope(req), BigInt(params.id), body, req.get('Idempotency-Key')),
    });
  };
  return { availability, create, list, detail, cancel, noShow, extendPreview, extend, amendPreview, amend };
}
