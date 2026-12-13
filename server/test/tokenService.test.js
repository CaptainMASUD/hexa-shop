import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { env } from '../src/config/env.js';
import Session from '../src/models/Session.js';
import User from '../src/models/User.js';
import { hashToken } from '../src/utils/security.js';
import { rotateRefreshToken } from '../src/services/tokenService.js';

test('rotateRefreshToken returns isGraceReuse=true and omits old token during concurrent reload race', async () => {
  const prevJwtSecret = env.JWT_SECRET;
  const prevRefreshSecret = env.REFRESH_TOKEN_SECRET;
  env.JWT_SECRET = 'test-access-secret';
  env.REFRESH_TOKEN_SECRET = 'test-refresh-secret';

  const rawToken = jwt.sign(
    { sub: '64d111111111111111111111', sid: '64d222222222222222222222', type: 'refresh' },
    env.REFRESH_TOKEN_SECRET,
    { expiresIn: '1d' },
  );

  const origSessionFindById = Session.findById;
  const origUserFindById = User.findById;

  Session.findById = async (id) => {
    if (String(id) === '64d222222222222222222222') {
      return {
        _id: '64d222222222222222222222',
        user: '64d111111111111111111111',
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: new Date(Date.now() - 2000), // revoked 2s ago (within grace window)
        rotatedTo: '64d333333333333333333333',
      };
    }
    return {
      _id: '64d333333333333333333333',
      user: '64d111111111111111111111',
      expiresAt: new Date(Date.now() + 120_000),
      revokedAt: null,
    };
  };

  User.findById = async () => ({
    _id: '64d111111111111111111111',
    role: 'user',
    isActive: true,
    toPublicJSON: () => ({ id: '64d111111111111111111111', role: 'user' }),
  });

  try {
    const result = await rotateRefreshToken(rawToken);
    assert.equal(result.isGraceReuse, true);
    assert.equal(result.refreshToken, null);
    assert.ok(result.accessToken);
  } finally {
    Session.findById = origSessionFindById;
    User.findById = origUserFindById;
    env.JWT_SECRET = prevJwtSecret;
    env.REFRESH_TOKEN_SECRET = prevRefreshSecret;
  }
});
