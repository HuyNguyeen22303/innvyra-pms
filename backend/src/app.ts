import { platformSubscriptionRoutes } from './modules/hotels/subscription.routes.js';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import type { Env } from './config/env.js';
import { corsOptions } from './config/cors.js';
import { openApiDocument } from './config/swagger.js';
import { errorHandler, notFound } from './middlewares/error.middleware.js';
import { AuthService } from './modules/auth/auth.service.js';
import type { AuthRepository } from './modules/auth/auth.types.js';
import { apiRoutes } from './routes/index.js';
import type { RoomTypeRepository } from './modules/room-types/room-type.types.js';
import type { RoomRepository } from './modules/rooms/room.types.js';
import type { GuestRepository } from './modules/guests/guest.types.js';
import type { ReservationRepository } from './modules/reservations/reservation.types.js';
import type { StayRepository } from './modules/stays/stay.types.js';
import type { BillingRepository } from './modules/billing/billing.types.js';
import type { HousekeepingRepository } from './modules/housekeeping/housekeeping.types.js';
import type { MaintenanceRepository } from './modules/maintenance/maintenance.types.js';
import type { ReportRepository } from './modules/reports/report.types.js';
import type { EmployeeRepository } from './modules/employees/employee.types.js';
import type { InventoryRepository } from './modules/inventory/inventory.types.js';
import type { PlatformAuthRepository } from './modules/platform-auth/platform-auth.types.js';
import { PlatformAuthService } from './modules/platform-auth/platform-auth.service.js';
import { platformRoutes } from './modules/platform-auth/platform-auth.routes.js';
import type { HotelManagementService } from './modules/hotels/hotel.service.js';
import { ownHotelRoutes, platformHotelRoutes } from './modules/hotels/hotel.routes.js';
import { paymentQrRoutes } from './modules/payment-qr/payment-qr.routes.js';
import type { PrismaPaymentQrRepository } from './modules/payment-qr/payment-qr.repository.js';
export type OperationsRepositories = {
  housekeeping: HousekeepingRepository;
  maintenance: MaintenanceRepository;
};

export type RoomRepositories = { roomTypes: RoomTypeRepository; rooms: RoomRepository };

export function createApp(
  env: Env,
  repository: AuthRepository,
  rooms: RoomRepositories,
  guests: GuestRepository,
  reservations: ReservationRepository,
  stays?: StayRepository,
  billing?: BillingRepository,
  operations?: OperationsRepositories,
  reports?: ReportRepository,
  employees?: EmployeeRepository,
  inventory?: InventoryRepository,
  platformAuth?: PlatformAuthRepository,
  hotels?: HotelManagementService,
  paymentQr?: PrismaPaymentQrRepository,
) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  app.set('json replacer', (_key: string, value: unknown) =>
    typeof value === 'bigint' ? value.toString() : value,
  );
  app.use(
    helmet({
      ...(env.NODE_ENV !== 'production' ? { strictTransportSecurity: false } : {}),
      contentSecurityPolicy: {
        directives: { upgradeInsecureRequests: env.NODE_ENV === 'production' ? [] : null },
      },
    }),
  );
  app.use(cors(corsOptions(env)));
  app.use(express.json({ limit: '16kb' }));
  app.use(cookieParser());
  app.get('/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, data: { status: 'ok' } });
  });
  if (paymentQr)
    app.use('/api/v1', paymentQrRoutes(paymentQr, new AuthService(repository, env), env));
  if (platformAuth) {
    const platformService = new PlatformAuthService(platformAuth, env);
    app.use(
      '/api/v1/platform',
      platformRoutes(
        platformService,
        env,
        hotels ? platformHotelRoutes(hotels, platformService, env) : undefined,
        hotels ? platformSubscriptionRoutes(hotels.subscriptions, platformService, env) : undefined,
      ),
    );
  }
  if (hotels)
    app.use('/api/v1/hotel', ownHotelRoutes(hotels, new AuthService(repository, env), env));
  app.get('/api-docs/openapi.json', (_req, res) => {
    res.json(openApiDocument);
  });
  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(openApiDocument, {
      swaggerOptions: { persistAuthorization: false, withCredentials: true },
    }),
  );
  app.use(
    '/api/v1',
    apiRoutes(
      new AuthService(repository, env),
      env,
      rooms,
      guests,
      reservations,
      stays,
      billing,
      operations,
      reports,
      employees,
      inventory,
    ),
  );
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
