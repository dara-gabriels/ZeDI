import { describe, it, expect, vi } from 'vitest';
import { AgentAutomationQueue } from './agent-automation-queue.service';

vi.mock('bullmq', () => {
  const addMock = vi.fn().mockResolvedValue({});
  return {
    Queue: vi.fn().mockImplementation(() => ({ add: addMock })),
    __addMock: addMock,
  };
});

describe('AgentAutomationQueue', () => {
  it('creates a Queue on module init', async () => {
    const { Queue } = await import('bullmq');
    const svc = new AgentAutomationQueue({} as never);
    svc.onModuleInit();
    expect(Queue).toHaveBeenCalledWith('agent-automation', expect.objectContaining({ connection: {} }));
  });

  it('enqueues an inbound-deposit job with amountKobo serialized to a string', async () => {
    const bullmq = (await import('bullmq')) as unknown as { __addMock: ReturnType<typeof vi.fn> };
    const svc = new AgentAutomationQueue({} as never);
    svc.onModuleInit();
    await svc.enqueueInboundDeposit('user-1', BigInt(150_000));
    expect(bullmq.__addMock).toHaveBeenCalledWith('inbound-deposit', {
      userId: 'user-1',
      amountKobo: '150000', // bigint -> string, since BullMQ job data is JSON over Redis
    });
  });
});
