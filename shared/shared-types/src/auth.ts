export interface TokenPairDTO {
  /** Short-lived access token (15 min, RS256 JWT) */
  accessToken: string;
  /** Refresh token is set as HttpOnly cookie — not returned in body */
}

export interface SignupDTO {
  phone: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface LoginDTO {
  email: string;
  password: string;
  deviceId: string;
  deviceFingerprint: string;
}
