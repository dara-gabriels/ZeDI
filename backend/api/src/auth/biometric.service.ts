import { Injectable, UnauthorizedException, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JwtTokenService } from './jwt.service';
import { SessionService } from './session.service';
import { DeviceService } from './device.service';

@Injectable()
export class BiometricService {
  private readonly logger = new Logger(BiometricService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtTokenService,
    private sessionService: SessionService,
    private deviceService: DeviceService,
  ) {}

  /**
   * Generate registration options for WebAuthn
   */
  async generateRegistrationOptions(userId: string, deviceName?: string) {
    const credentials = await this.prisma.webAuthnCredential.findMany({
      where: { userId },
    });

    const options = {
      challenge: this.generateChallenge(),
      rp: {
        name: 'ZeDI Wallet',
        id: this.getRpId(),
      },
      user: {
        id: userId,
        name: deviceName || 'Biometric Device',
        displayName: deviceName || 'Biometric Device',
      },
      pubKeyCredParams: [
        { alg: -7, type: 'public-key' }, // ES256
        { alg: -257, type: 'public-key' }, // RS256
      ],
      excludeCredentials: credentials.map((cred) => ({
        id: cred.credentialId,
        type: 'public-key' as const,
        transports: ['internal', 'hybrid'] as string[],
      })),
      authenticatorSelection: {
        authenticatorAttachment: 'platform' as const,
        userVerification: 'required' as const,
      },
      attestation: 'none' as const,
      timeout: 60000,
    };

    // Store challenge temporarily (in production, use Redis with TTL)
    await this.storeChallenge(userId, options.challenge);

    return options;
  }

  /**
   * Verify and store the credential after registration
   */
  async verifyRegistration(
    userId: string,
    credential: {
      id: string;
      rawId: string;
      response: {
        clientDataJSON: string;
        attestationObject: string;
      };
      type: string;
    },
    deviceInfo: { deviceId: string; fingerprint: string; platform: string; userAgent?: string },
  ) {
    // Verify challenge
    const storedChallenge = await this.getChallenge(userId);
    if (!storedChallenge) {
      throw new BadRequestException('Registration challenge expired or invalid.');
    }

    // Parse client data to verify challenge
    const clientData = JSON.parse(
      Buffer.from(credential.response.clientDataJSON, 'base64url').toString(),
    );

    if (clientData.challenge !== storedChallenge) {
      throw new BadRequestException('Challenge mismatch.');
    }

    // In production: verify attestation using @simplewebauthn/server
    // For now, we trust the browser's WebAuthn implementation

    // Store the credential
    const publicKey = Buffer.from(credential.response.attestationObject, 'base64url').toString('base64url');

    await this.prisma.webAuthnCredential.create({
      data: {
        userId,
        credentialId: credential.id,
        publicKey,
        deviceName: deviceInfo.platform,
      },
    });

    await this.clearChallenge(userId);

    this.logger.log(`Biometric credential registered for user: ${userId}`);

    return { success: true };
  }

  /**
   * Generate authentication options for WebAuthn login
   */
  async generateAuthenticationOptions(deviceId?: string) {
    // Allow empty options for discoverable credentials (passkey)
    const options = {
      challenge: this.generateChallenge(),
      rpId: this.getRpId(),
      allowCredentials: [] as { id: string; type: 'public-key'; transports: string[] }[],
      userVerification: 'required' as const,
      timeout: 60000,
    };

    // Store challenge with device fingerprint for lookup
    await this.storeChallenge(`auth_${deviceId || 'unknown'}`, options.challenge);

    return options;
  }

  /**
   * Verify authentication and return tokens
   */
  async verifyAuthentication(
    credential: {
      id: string;
      rawId: string;
      response: {
        authenticatorData: string;
        clientDataJSON: string;
        signature: string;
        userHandle?: string;
      };
      type: string;
      clientExtensionResults?: Record<string, unknown>;
    },
    deviceInfo: { deviceId: string; fingerprint: string; platform: string; userAgent?: string },
  ) {
    // Find the credential by ID
    const storedCredential = await this.prisma.webAuthnCredential.findUnique({
      where: { credentialId: credential.id },
    });

    if (!storedCredential) {
      throw new UnauthorizedException('Credential not found.');
    }

    // Verify challenge
    const challengeKey = `auth_${deviceInfo.deviceId}`;
    const storedChallenge = await this.getChallenge(challengeKey);
    if (!storedChallenge) {
      throw new BadRequestException('Authentication challenge expired.');
    }

    // Parse client data
    const clientData = JSON.parse(
      Buffer.from(credential.response.clientDataJSON, 'base64url').toString(),
    );

    if (clientData.challenge !== storedChallenge) {
      throw new BadRequestException('Challenge mismatch.');
    }

    // In production: verify signature using @simplewebauthn/server
    // For now, we trust the browser's WebAuthn verification

    // Update last used
    await this.prisma.webAuthnCredential.update({
      where: { id: storedCredential.id },
      data: { lastUsedAt: new Date() },
    });

    // Get user and create session
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: storedCredential.userId },
    });

    const device = await this.deviceService.registerOrUpdate({
      userId: user.id,
      deviceId: deviceInfo.deviceId,
      fingerprint: deviceInfo.fingerprint,
      platform: deviceInfo.platform,
      userAgent: deviceInfo.userAgent,
    });

    const { session, rawRefreshToken } = await this.sessionService.create(
      user.id,
      device.id,
    );

    const accessToken = await this.jwtService.signAccessToken({
      sub: user.id,
      email: user.email,
      kycLevel: user.kycLevel,
      deviceId: device.deviceId,
      sessionId: session.id,
    });

    await this.clearChallenge(challengeKey);

    this.logger.log(`Biometric login successful for user: ${user.id}`);

    return { accessToken, refreshToken: rawRefreshToken };
  }

  /**
   * Check if user has biometric credentials
   */
  async hasCredentials(userId: string): Promise<boolean> {
    const count = await this.prisma.webAuthnCredential.count({
      where: { userId },
    });
    return count > 0;
  }

  /**
   * Remove all biometric credentials for a user
   */
  async removeAllCredentials(userId: string): Promise<void> {
    await this.prisma.webAuthnCredential.deleteMany({
      where: { userId },
    });
    this.logger.log(`All biometric credentials removed for user: ${userId}`);
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  private generateChallenge(): string {
    return Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
  }

  private getRpId(): string {
    // In production, use the actual domain
    return process.env.WEBAUTHN_RP_ID || 'localhost';
  }

  // Simple in-memory challenge store (use Redis in production)
  private challengeStore = new Map<string, string>();

  private async storeChallenge(key: string, challenge: string): Promise<void> {
    this.challengeStore.set(key, challenge);
    // Auto-expire after 5 minutes
    setTimeout(() => this.challengeStore.delete(key), 5 * 60 * 1000);
  }

  private async getChallenge(key: string): Promise<string | undefined> {
    return this.challengeStore.get(key);
  }

  private async clearChallenge(key: string): Promise<void> {
    this.challengeStore.delete(key);
  }
}
