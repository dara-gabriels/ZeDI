export type KycLevel = 0 | 1 | 2 | 3 | 4;

export interface KycStatusDTO {
  userId: string;
  level: KycLevel;
  ninVerified: boolean;
  addressVerified: boolean;
  bvnVerified: boolean;
  livenessVerified: boolean;
  faceMatchVerified: boolean;
  pepCleared: boolean;
}
