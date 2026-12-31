import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const DEFAULT_TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const RATE_LIMIT_MAX_ATTEMPTS = 8;
const MAX_FAILED_IP_ENTRIES = 1000;
const MAX_ACTIVE_TOKENS = 64;
const MIN_PASSCODE_LENGTH = 4;
const MAX_PASSCODE_LENGTH = 64;

interface ClaimedPasscodeRecord {
  salt: Buffer;
  hash: Buffer;
}

interface FailedAttemptBucket {
  count: number;
  windowStart: number;
}

interface TokenPayload {
  jti: string;
  iat: number;
  exp: number;
}

export interface AdminLabAuthOptions {
  getEnvPasscode?: () => string | undefined;
  sessionSecret?: string;
  tokenTtlMs?: number;
  now?: () => number;
}

export interface AdminLabStatusResult {
  configured: boolean;
  requiresFirstRunSetup: boolean;
  unlocked: boolean;
}

export type AdminLabAuthActionResult =
  | { ok: true; token: string; expiresAt: number }
  | {
      ok: false;
      status: number;
      code:
        | 'INVALID_PASSCODE_FORMAT'
        | 'ALREADY_CONFIGURED'
        | 'NOT_CONFIGURED'
        | 'INVALID_CREDENTIALS'
        | 'RATE_LIMITED';
      message: string;
    };

function sha256Digest(input: string): Buffer {
  return crypto.createHash('sha256').update(input, 'utf8').digest();
}

function timingSafeStringCompare(a: string, b: string): boolean {
  const hashA = sha256Digest(a);
  const hashB = sha256Digest(b);
  return crypto.timingSafeEqual(hashA, hashB);
}

function extractBearerToken(authHeader: unknown): string | null {
  if (typeof authHeader !== 'string') return null;
  const trimmed = authHeader.trim();
  if (!trimmed.toLowerCase().startsWith('bearer ')) return null;
  const token = trimmed.slice(7).trim();
  return token.length > 0 ? token : null;
}

function normalizePasscode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (
    trimmed.length < MIN_PASSCODE_LENGTH ||
    trimmed.length > MAX_PASSCODE_LENGTH
  ) {
    return null;
  }
  return trimmed;
}

export class AdminLabAuthManager {
  private readonly getEnvPasscode: () => string | undefined;
  private readonly signingKey: Buffer;
  private readonly tokenTtlMs: number;
  private readonly now: () => number;

  private claimedRecord: ClaimedPasscodeRecord | null = null;
  private readonly activeTokens = new Map<string, number>();
  private readonly failedAttemptsByIp = new Map<string, FailedAttemptBucket>();

  constructor(options: AdminLabAuthOptions = {}) {
    this.getEnvPasscode =
      options.getEnvPasscode ?? (() => process.env.ADMIN_LAB_PASSCODE);
    const rawSecret =
      options.sessionSecret ??
      process.env.ADMIN_LAB_SESSION_SECRET ??
      crypto.randomBytes(32).toString('hex');
    this.signingKey = sha256Digest(rawSecret);
    this.tokenTtlMs = options.tokenTtlMs ?? DEFAULT_TOKEN_TTL_MS;
    this.now = options.now ?? (() => Date.now());
  }

  private getActiveEnvPasscode(): string | null {
    const raw = this.getEnvPasscode();
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    return trimmed.length >= MIN_PASSCODE_LENGTH ? trimmed : null;
  }

  private pruneExpired(): void {
    const current = this.now();
    for (const [jti, exp] of this.activeTokens.entries()) {
      if (exp <= current) {
        this.activeTokens.delete(jti);
      }
    }
    for (const [ip, bucket] of this.failedAttemptsByIp.entries()) {
      if (current - bucket.windowStart > RATE_LIMIT_WINDOW_MS) {
        this.failedAttemptsByIp.delete(ip);
      }
    }
  }

  private isRateLimited(clientIp: string): boolean {
    this.pruneExpired();
    const bucket = this.failedAttemptsByIp.get(clientIp);
    if (!bucket) return false;
    return bucket.count >= RATE_LIMIT_MAX_ATTEMPTS;
  }

  private recordFailedAttempt(clientIp: string): void {
    const current = this.now();
    const existing = this.failedAttemptsByIp.get(clientIp);
    if (!existing || current - existing.windowStart > RATE_LIMIT_WINDOW_MS) {
      if (this.failedAttemptsByIp.size >= MAX_FAILED_IP_ENTRIES) {
        const oldestKey = this.failedAttemptsByIp.keys().next().value;
        if (oldestKey !== undefined) this.failedAttemptsByIp.delete(oldestKey);
      }
      this.failedAttemptsByIp.set(clientIp, { count: 1, windowStart: current });
      return;
    }
    existing.count += 1;
  }

  private clearFailedAttempts(clientIp: string): void {
    this.failedAttemptsByIp.delete(clientIp);
  }

  private signTokenPayload(payloadB64: string): string {
    return crypto
      .createHmac('sha256', this.signingKey)
      .update(payloadB64, 'utf8')
      .digest('base64url');
  }

  private issueToken(): { token: string; expiresAt: number } {
    this.pruneExpired();
    const issuedAt = this.now();
    const expiresAt = issuedAt + this.tokenTtlMs;
    const jti = crypto.randomBytes(16).toString('hex');
    const payload: TokenPayload = { jti, iat: issuedAt, exp: expiresAt };
    const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString(
      'base64url'
    );
    const sigB64 = this.signTokenPayload(payloadB64);
    if (this.activeTokens.size >= MAX_ACTIVE_TOKENS) {
      const oldestJti = this.activeTokens.keys().next().value;
      if (oldestJti !== undefined) this.activeTokens.delete(oldestJti);
    }
    this.activeTokens.set(jti, expiresAt);
    return { token: `v1.${payloadB64}.${sigB64}`, expiresAt };
  }

  private parseAndVerifyToken(token: string | null): TokenPayload | null {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 3 || parts[0] !== 'v1') return null;

    const [, payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64) return null;

    const expectedSig = this.signTokenPayload(payloadB64);
    const sigBuf = Buffer.from(sigB64, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (
      sigBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(sigBuf, expectedBuf)
    ) {
      return null;
    }

    try {
      const parsed = JSON.parse(
        Buffer.from(payloadB64, 'base64url').toString('utf8')
      ) as Partial<TokenPayload>;
      if (
        typeof parsed.jti !== 'string' ||
        typeof parsed.exp !== 'number' ||
        typeof parsed.iat !== 'number'
      ) {
        return null;
      }
      const current = this.now();
      if (parsed.exp <= current) {
        this.activeTokens.delete(parsed.jti);
        return null;
      }
      const activeExp = this.activeTokens.get(parsed.jti);
      if (!activeExp || activeExp <= current) {
        return null;
      }
      return { jti: parsed.jti, iat: parsed.iat, exp: parsed.exp };
    } catch {
      return null;
    }
  }

  public isConfigured(): boolean {
    return this.getActiveEnvPasscode() !== null || this.claimedRecord !== null;
  }

  public getStatus(authHeader: unknown): AdminLabStatusResult {
    const token = extractBearerToken(authHeader);
    const configured = this.isConfigured();
    return {
      configured,
      requiresFirstRunSetup: !configured,
      unlocked: this.parseAndVerifyToken(token) !== null,
    };
  }

  public verifyAuthorizationHeader(authHeader: unknown): boolean {
    const token = extractBearerToken(authHeader);
    return this.parseAndVerifyToken(token) !== null;
  }

  public claimFirstRunPasscode(rawPasscode: unknown): AdminLabAuthActionResult {
    if (this.isConfigured()) {
      return {
        ok: false,
        status: 409,
        code: 'ALREADY_CONFIGURED',
        message: 'Yönetici test şifresi zaten tanımlanmış.',
      };
    }

    const passcode = normalizePasscode(rawPasscode);
    if (!passcode) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_PASSCODE_FORMAT',
        message: 'Şifre en az 4, en fazla 64 karakter olmalıdır.',
      };
    }

    const salt = crypto.randomBytes(16);
    const hash = crypto.scryptSync(passcode, salt, 32);
    this.claimedRecord = { salt, hash };

    const { token, expiresAt } = this.issueToken();
    return { ok: true, token, expiresAt };
  }

  public unlockWithPasscode(
    rawPasscode: unknown,
    clientIp = 'unknown'
  ): AdminLabAuthActionResult {
    if (this.isRateLimited(clientIp)) {
      return {
        ok: false,
        status: 429,
        code: 'RATE_LIMITED',
        message: 'Çok fazla hatalı deneme yapıldı. Lütfen birkaç dakika sonra tekrar deneyin.',
      };
    }

    const passcode = normalizePasscode(rawPasscode);
    if (!passcode) {
      this.recordFailedAttempt(clientIp);
      return {
        ok: false,
        status: 400,
        code: 'INVALID_PASSCODE_FORMAT',
        message: 'Şifre en az 4 karakter olmalıdır.',
      };
    }

    const envPasscode = this.getActiveEnvPasscode();
    let matched = false;

    if (envPasscode !== null) {
      matched = timingSafeStringCompare(passcode, envPasscode);
    } else if (this.claimedRecord !== null) {
      const derived = crypto.scryptSync(passcode, this.claimedRecord.salt, 32);
      matched =
        derived.length === this.claimedRecord.hash.length &&
        crypto.timingSafeEqual(derived, this.claimedRecord.hash);
    } else {
      return {
        ok: false,
        status: 403,
        code: 'NOT_CONFIGURED',
        message: 'Henüz yönetici şifresi tanımlanmamış. İlk kurulumu tamamlayın.',
      };
    }

    if (!matched) {
      this.recordFailedAttempt(clientIp);
      return {
        ok: false,
        status: 403,
        code: 'INVALID_CREDENTIALS',
        message: 'Yönetici şifresi geçersiz.',
      };
    }

    this.clearFailedAttempts(clientIp);
    const { token, expiresAt } = this.issueToken();
    return { ok: true, token, expiresAt };
  }

  public revokeAuthorizationHeader(authHeader: unknown): void {
    const token = extractBearerToken(authHeader);
    const verified = this.parseAndVerifyToken(token);
    if (verified) {
      this.activeTokens.delete(verified.jti);
    }
  }

  public createRequireAuthMiddleware() {
    return (req: Request, res: Response, next: NextFunction): void => {
      if (!this.verifyAuthorizationHeader(req.headers.authorization)) {
        res.status(403).json({
          ok: false,
          code: 'ADMIN_LAB_LOCKED',
          message: 'Bu özellik yalnızca yönetici AI test modunda etkindir.',
        });
        return;
      }
      next();
    };
  }
}

export const adminLabAuth = new AdminLabAuthManager();
export const requireAdminLabAuth = adminLabAuth.createRequireAuthMiddleware();
