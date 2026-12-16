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
import { platformSubscriptionRoutes } from './modules/hotels/subscription.routes.js';
import { paymentQrRoutes } from './modules/payment-qr/payment-qr.routes.js';
import type { PrismaPaymentQrRepository } from './modules/payment-qr/payment-qr.repository.js';

export type OperationsRepositories = {
  housekeeping: HousekeepingRepository;
  maintenance: MaintenanceRepository;
};

export type RoomRepositories = { roomTypes: RoomTypeRepository; rooms: RoomRepository };

export type AppDependencies = {
  env: Env;
  auth: AuthRepository;
  rooms: RoomRepositories;
  guests: GuestRepository;
  reservations: ReservationRepository;
  stays?: StayRepository | undefined;
  billing?: BillingRepository | undefined;
  operations?: OperationsRepositories | undefined;
  reports?: ReportRepository | undefined;
  employees?: EmployeeRepository | undefined;
  inventory?: InventoryRepository | undefined;
  platformAuth?: PlatformAuthRepository | undefined;
  hotels?: HotelManagementService | undefined;
  paymentQr?: PrismaPaymentQrRepository | undefined;
};

function isAppDependencies(value: Env | AppDependencies): value is AppDependencies {
  return 'env' in value && 'auth' in value;
}

function normalizeDependencies(
  envOrDeps: Env | AppDependencies,
  repository?: AuthRepository,
  rooms?: RoomRepositories,
  guests?: GuestRepository,
  reservations?: ReservationRepository,
  stays?: StayRepository,
  billing?: BillingRepository,
  operations?: OperationsRepositories,
  reports?: ReportRepository,
  employees?: EmployeeRepository,
  inventory?: InventoryRepository,
  platformAuth?: PlatformAuthRepository,
  hotels?: HotelManagementService,
  paymentQr?: PrismaPaymentQrRepository,
): AppDependencies {
  if (isAppDependencies(envOrDeps)) return envOrDeps;
  if (!repository || !rooms || !guests || !reservations) {
    throw new TypeError('createApp requires auth, rooms, guests, and reservations repositories');
  }
  return {
    env: envOrDeps,
    auth: repository,
    rooms,
    guests,
    reservations,
    stays,
    billing,
    operations,
    reports,
    employees,
    inventory,
    platformAuth,
    hotels,
    paymentQr,
  };
}

export function createApp(deps: AppDependencies): express.Express;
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
): express.Express;
export function createApp(
  envOrDeps: Env | AppDependencies,
  repository?: AuthRepository,
  rooms?: RoomRepositories,
  guests?: GuestRepository,
  reservations?: ReservationRepository,
  stays?: StayRepository,
  billing?: BillingRepository,
  operations?: OperationsRepositories,
  reports?: ReportRepository,
  employees?: EmployeeRepository,
  inventory?: InventoryRepository,
  platformAuth?: PlatformAuthRepository,
  hotels?: HotelManagementService,
  paymentQr?: PrismaPaymentQrRepository,
): express.Express {
  const deps = normalizeDependencies(
    envOrDeps,
    repository,
    rooms,
    guests,
    reservations,
    stays,
    billing,
    operations,
    reports,
    employees,
    inventory,
    platformAuth,
    hotels,
    paymentQr,
  );
  const { env } = deps;
  const authService = new AuthService(deps.auth, env);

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
  if (deps.paymentQr) app.use('/api/v1', paymentQrRoutes(deps.paymentQr, authService, env));
  if (deps.platformAuth) {
    const platformService = new PlatformAuthService(deps.platformAuth, env);
    app.use(
      '/api/v1/platform',
      platformRoutes(
        platformService,
        env,
        deps.hotels ? platformHotelRoutes(deps.hotels, platformService, env) : undefined,
        deps.hotels
          ? platformSubscriptionRoutes(deps.hotels.subscriptions, platformService, env)
          : undefined,
      ),
    );
  }
  if (deps.hotels) app.use('/api/v1/hotel', ownHotelRoutes(deps.hotels, authService, env));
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
    apiRoutes({
      authService,
      env,
      rooms: deps.rooms,
      guests: deps.guests,
      reservations: deps.reservations,
      stays: deps.stays,
      billing: deps.billing,
      operations: deps.operations,
      reports: deps.reports,
      employees: deps.employees,
      inventory: deps.inventory,
    }),
  );
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
