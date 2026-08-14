export interface SmsAdapter {
  /**
   * Send a one-time passcode via SMS.
   * Returns the provider's message reference ID.
   */
  sendOtp(phone: string, code: string): Promise<{ reference: string }>;
}

export const SMS_ADAPTER = Symbol('SMS_ADAPTER');
