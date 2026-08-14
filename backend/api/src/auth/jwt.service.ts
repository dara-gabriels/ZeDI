import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as jose from 'jose';
import { createHash, randomBytes } from 'crypto';

export interface AccessTokenPayload {
  sub: string;      // userId
  email: string;
  kycLevel: number;
  deviceId: string;
  sessionId: string;
}

export interface RefreshTokenData {
  /** Raw token (returned to client once, stored as hash) */
  raw: string;
  /** SHA-256 hex hash stored in DB */
  hash: string;
  expiresAt: Date;
}

@Injectable()
export class JwtTokenService {
  private privateKey!: jose.KeyLike;
  private publicKey!: jose.KeyLike;
  private readonly accessExpirySeconds: number;
  private readonly refreshExpirySeconds: number;

  constructor(private config: ConfigService) {
    this.accessExpirySeconds = config.get<number>('JWT_ACCESS_EXPIRY_SECONDS', 900);
    this.refreshExpirySeconds = config.get<number>('JWT_REFRESH_EXPIRY_SECONDS', 2592000);
    void this.loadKeys();
  }

  private async loadKeys() {
    const privB64 = this.config.get<string>('JWT_PRIVATE_KEY_BASE64');
    const pubB64 = this.config.get<string>('JWT_PUBLIC_KEY_BASE64');
    if (!privB64 || !pubB64) {
      throw new Error('JWT_PRIVATE_KEY_BASE64 and JWT_PUBLIC_KEY_BASE64 are required');
    }
    const privPem = Buffer.from(privB64, 'base64').toString('utf-8');
    const pubPem = Buffer.from(pubB64, 'base64').toString('utf-8');
    this.privateKey = await jose.importPKCS8(privPem, 'RS256');
    this.publicKey = await jose.importSPKI(pubPem, 'RS256');
  }

  async signAccessToken(payload: AccessTokenPayload): Promise<string> {
    return new jose.SignJWT({ ...payload })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuedAt()
      .setExpirationTime(`${this.accessExpirySeconds}s`)
      .setIssuer('zedi-api')
      .setAudience('zedi-web')
      .sign(this.privateKey);
  }

  async verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    try {
      const { payload } = await jose.jwtVerify(token, this.publicKey, {
        issuer: 'zedi-api',
        audience: 'zedi-web',
      });
      return payload as unknown as AccessTokenPayload;
    } catch {
      throw new UnauthorizedException('Invalid or expired access token.');
    }
  }

  generateRefreshToken(): RefreshTokenData {
    const raw = randomBytes(64).toString('hex');
    const hash = createHash('sha256').update(raw).digest('hex');
    const expiresAt = new Date(Date.now() + this.refreshExpirySeconds * 1000);
    return { raw, hash, expiresAt };
  }
}
