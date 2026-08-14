import { Module, forwardRef } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WalletModule } from '../wallet/wallet.module';
import { AgentAutomationQueueModule } from '../agent/agent-automation-queue.module';
import { SMS_ADAPTER } from './sms/sms.adapter';
import { TermiiProvider } from './sms/termii.provider';
import { SendchampProvider } from './sms/sendchamp.provider';
import { FailoverSmsProvider } from './sms/failover-sms.provider';
import { MockSmsProvider } from './sms/mock-sms.provider';
import { EMAIL_ADAPTER } from './email/email.adapter';
import { ResendProvider } from './email/resend.provider';
import { MockEmailProvider } from './email/mock-email.provider';
import { NIN_ADAPTER } from './nin/nin.adapter';
import { DojahProvider } from './nin/dojah.provider';
import { VerifyMeNinProvider } from './nin/verifyme.provider';
import { FailoverNinProvider } from './nin/failover-nin.provider';
import { MockNinProvider } from './nin/mock-nin.provider';
import { VIRTUAL_ACCOUNT_ADAPTER } from './virtual-account/virtual-account.adapter';
import { PaystackDvaProvider } from './virtual-account/paystack-dva.provider';
import { KorapayVirtualAccountProvider } from './virtual-account/korapay-va.provider';
import { MockVirtualAccountProvider } from './virtual-account/mock-virtual-account.provider';
import { NAME_ENQUIRY_ADAPTER } from './name-enquiry/name-enquiry.adapter';
import { PaystackNameEnquiryProvider } from './name-enquiry/paystack-name-enquiry.provider';
import { MockNameEnquiryProvider } from './name-enquiry/mock-name-enquiry.provider';
import { TRANSFER_ADAPTER } from './transfer/transfer.adapter';
import { PaystackTransferProvider } from './transfer/paystack-transfer.provider';
import { KorapayTransferProvider } from './transfer/korapay-transfer.provider';
import { FailoverTransferProvider } from './transfer/failover-transfer.provider';
import { MockTransferProvider } from './transfer/mock-transfer.provider';
import { BILLS_ADAPTER } from './bills/bills.adapter';
import { FlutterwaveBillsProvider } from './bills/flutterwave-bills.provider';
import { VTpassBillsProvider } from './bills/vtpass-bills.provider';
import { FailoverBillsProvider } from './bills/failover-bills.provider';
import { MockBillsProvider } from './bills/mock-bills.provider';
import { IDENTITY_ADAPTER } from './identity/identity.adapter';
import { RealIdentityProvider } from './identity/real-identity.provider';
import { MockIdentityProvider } from './identity/mock-identity.provider';
import { KorapayProvider, KorapayWebhookController } from './korapay';

function isProduction(config: ConfigService) {
  return config.get('NODE_ENV') === 'production';
}

@Module({
  imports: [forwardRef(() => WalletModule), AgentAutomationQueueModule],
  providers: [
    TermiiProvider,
    SendchampProvider,
    FailoverSmsProvider,
    MockSmsProvider,
    {
      provide: SMS_ADAPTER,
      inject: [ConfigService, TermiiProvider, FailoverSmsProvider, MockSmsProvider],
      useFactory: (
        config: ConfigService,
        primaryOnly: TermiiProvider,
        withFailover: FailoverSmsProvider,
        mock: MockSmsProvider,
      ) => {
        if (!isProduction(config)) return mock;
        return config.get('SMS_FAILOVER_ENABLED') === 'true' ? withFailover : primaryOnly;
      },
    },
    ResendProvider,
    MockEmailProvider,
    {
      provide: EMAIL_ADAPTER,
      inject: [ConfigService, ResendProvider, MockEmailProvider],
      useFactory: (config: ConfigService, real: ResendProvider, mock: MockEmailProvider) =>
        isProduction(config) ? real : mock,
    },
    DojahProvider,
    VerifyMeNinProvider,
    FailoverNinProvider,
    MockNinProvider,
    {
      provide: NIN_ADAPTER,
      inject: [ConfigService, DojahProvider, FailoverNinProvider, MockNinProvider],
      useFactory: (
        config: ConfigService,
        primaryOnly: DojahProvider,
        withFailover: FailoverNinProvider,
        mock: MockNinProvider,
      ) => {
        if (!isProduction(config)) return mock;
        return config.get('NIN_FAILOVER_ENABLED') === 'true' ? withFailover : primaryOnly;
      },
    },
    PaystackDvaProvider,
    KorapayVirtualAccountProvider,
    MockVirtualAccountProvider,
    {
      provide: VIRTUAL_ACCOUNT_ADAPTER,
      inject: [ConfigService, KorapayVirtualAccountProvider, MockVirtualAccountProvider],
      useFactory: (
        config: ConfigService,
        real: KorapayVirtualAccountProvider,
        mock: MockVirtualAccountProvider,
      ) => isProduction(config) ? real : mock,
    },
    PaystackNameEnquiryProvider,
    MockNameEnquiryProvider,
    {
      provide: NAME_ENQUIRY_ADAPTER,
      inject: [ConfigService, PaystackNameEnquiryProvider, MockNameEnquiryProvider],
      useFactory: (
        config: ConfigService,
        real: PaystackNameEnquiryProvider,
        mock: MockNameEnquiryProvider,
      ) => isProduction(config) ? real : mock,
    },
    PaystackTransferProvider,
    KorapayTransferProvider,
    FailoverTransferProvider,
    MockTransferProvider,
    {
      provide: TRANSFER_ADAPTER,
      inject: [ConfigService, PaystackTransferProvider, FailoverTransferProvider, MockTransferProvider],
      useFactory: (
        config: ConfigService,
        primaryOnly: PaystackTransferProvider,
        withFailover: FailoverTransferProvider,
        mock: MockTransferProvider,
      ) => {
        if (!isProduction(config)) return mock;
        // Opt-in: TRANSFER_FAILOVER_ENABLED must be explicitly set to route
        // through Korapay as a fallback. Defaults to false (Paystack-only,
        // the pre-existing behavior) so this doesn't silently change
        // production transfer behavior — Korapay's transfer path needs to be
        // verified against real credentials before it's live in the failure
        // path of real money movement. Flip once that's done. See
        // docs/rebuild-plan/03-PHASE-2-NIGERIA-RESILIENCE.md.
        return config.get('TRANSFER_FAILOVER_ENABLED') === 'true' ? withFailover : primaryOnly;
      },
    },
    FlutterwaveBillsProvider,
    VTpassBillsProvider,
    FailoverBillsProvider,
    MockBillsProvider,
    {
      provide: BILLS_ADAPTER,
      inject: [ConfigService, FlutterwaveBillsProvider, FailoverBillsProvider, MockBillsProvider],
      useFactory: (
        config: ConfigService,
        primaryOnly: FlutterwaveBillsProvider,
        withFailover: FailoverBillsProvider,
        mock: MockBillsProvider,
      ) => {
        if (!isProduction(config)) return mock;
        // Same opt-in pattern as TRANSFER_FAILOVER_ENABLED. Defaults off —
        // see docs/rebuild-plan/12-PHASE-2-BILLS-NIN-SMS-FAILOVER.md for why
        // (VTpass credentials + electricity/streaming's unverified serviceID
        // mapping both warrant a deliberate enable, not a default-on change
        // to a real-money path).
        return config.get('BILLS_FAILOVER_ENABLED') === 'true' ? withFailover : primaryOnly;
      },
    },
    RealIdentityProvider,
    MockIdentityProvider,
    {
      provide: IDENTITY_ADAPTER,
      inject: [ConfigService, RealIdentityProvider, MockIdentityProvider],
      useFactory: (
        config: ConfigService,
        real: RealIdentityProvider,
        mock: MockIdentityProvider,
      ) => isProduction(config) ? real : mock,
    },
    KorapayProvider,
  ],
  controllers: [KorapayWebhookController],
  exports: [SMS_ADAPTER, EMAIL_ADAPTER, NIN_ADAPTER, VIRTUAL_ACCOUNT_ADAPTER, NAME_ENQUIRY_ADAPTER, TRANSFER_ADAPTER, BILLS_ADAPTER, IDENTITY_ADAPTER, KorapayProvider, KorapayVirtualAccountProvider],
})
export class ProvidersModule {}
