import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { memoryGuests } from './guest-helpers.js';
import { MemoryAuthRepository, testEnv } from './helpers.js';
import { memoryReservations } from './reservation-helpers.js';
import { memoryRooms } from './room-helpers.js';

describe('GET /health', () => {
  const app = createApp(
    testEnv,
    new MemoryAuthRepository('unused-hash'),
    memoryRooms().repositories,
    memoryGuests().repository,
    memoryReservations().repository,
  );

  it('returns 200 OK with no-store cache control', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({ success: true, data: { status: 'ok' } });
  });

  it('supports HEAD requests for uptime monitors', async () => {
    const res = await request(app).head('/health');
    expect(res.status).toBe(200);
  });
});
