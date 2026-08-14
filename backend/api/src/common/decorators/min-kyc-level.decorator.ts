import { SetMetadata } from '@nestjs/common';

export const MIN_KYC_LEVEL_KEY = 'minKycLevel';
export const MinKycLevel = (level: number) => SetMetadata(MIN_KYC_LEVEL_KEY, level);
