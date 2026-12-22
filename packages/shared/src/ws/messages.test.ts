import { describe, expect, it } from 'vitest';
import {
  AgentMessageSchema,
  MAX_MESSAGE_BYTES,
  NOTICE_DURATION_MAX_MS,
  NOTICE_TEXT_MAX,
  ServerMessageSchema,
  TabletMessageSchema,
  createMessage,
  inboundSchemaFor,
  parseMessage,
} from './messages.js';

const raw = (value: unknown): string => JSON.stringify(value);

describe('ws contract', () => {
  it('accepts every tablet message', () => {
    const ok = [
      { type: 'view.changed', payload: { view: 'pc' } },
      { type: 'device.command', payload: { deviceId: 'd1', command: 'power', value: true } },
      { type: 'task.toggle', payload: { id: 't1', done: true } },
      { type: 'task.add', payload: { title: 'Comprar pao' } },
      { type: 'player.command', payload: { action: 'next' } },
      { type: 'ping', payload: {} },
    ];
    for (const m of ok) {
      expect(TabletMessageSchema.safeParse({ ...m, ts: 1 }).success, m.type).toBe(true);
    }
  });

  it('refuses a device.command outside the domain vocabulary', () => {
    for (const payload of [
      { deviceId: 'd1', command: 'on' },
      { deviceId: 'd1', command: 'power' },
      { deviceId: 'd1', command: 'color', value: 'red' },
      { command: 'power', value: true },
    ]) {
      const message = { type: 'device.command', payload, ts: 1 };
      expect(TabletMessageSchema.safeParse(message).success, raw(payload)).toBe(false);
    }
  });

  it('carries the state of all devices in device.updated', () => {
    const device = {
      id: 'd1',
      provider: 'fake',
      name: 'Tomada',
      room: 'Sala',
      type: 'plug' as const,
      capabilities: ['power' as const],
      online: false,
      state: { on: false },
    };
    const accepts = (payload: unknown) =>
      ServerMessageSchema.safeParse({ type: 'device.updated', payload, ts: 1 }).success;
    expect(accepts({ status: 'stale', fetchedAt: 1, data: [device], cause: 'timeout' })).toBe(true);
    expect(accepts({ status: 'error', fetchedAt: null, data: null })).toBe(true);
    expect(accepts({ status: 'ok', fetchedAt: 1, data: [{ ...device, type: 'tv' }] })).toBe(false);
    expect(accepts(device)).toBe(false);
  });

  it('carries the whole list of tasks in tasks.updated', () => {
    const accepts = (payload: unknown) =>
      ServerMessageSchema.safeParse({ type: 'tasks.updated', payload, ts: 1 }).success;
    const task = { id: 't1', title: 'Comprar pao', done: false };
    expect(accepts({ status: 'ok', fetchedAt: 1, data: [task] })).toBe(true);
    expect(accepts({ status: 'error', fetchedAt: null, data: null, cause: 'timeout' })).toBe(true);
    expect(accepts({ status: 'ok', fetchedAt: 1, data: [{ ...task, title: '' }] })).toBe(false);
    expect(accepts([task])).toBe(false);
  });

  it('takes a task.add with or without a commandId', () => {
    const accepts = (payload: unknown) =>
      TabletMessageSchema.safeParse({ type: 'task.add', payload, ts: 1 }).success;
    expect(accepts({ title: 'x' })).toBe(true);
    expect(accepts({ title: 'x', commandId: '3f0c9a52-0000-4000-8000-000000000000' })).toBe(true);
    expect(accepts({ title: 'x', commandId: 'short' })).toBe(false);
    expect(accepts({ title: 'x'.repeat(501) })).toBe(false);
  });

  it('validates the notice message', () => {
    const ok = createMessage('notice', { level: 'warn', text: 'Cena Relaxar acionada' }, 1);
    expect(ServerMessageSchema.safeParse(ok).success).toBe(true);
    const bad = [
      { level: 'fatal', text: 'x' },
      { level: 'info', text: '   ' },
      { level: 'info', text: 'x'.repeat(NOTICE_TEXT_MAX + 1) },
      { level: 'info', text: 'x', durationMs: 10 },
      { level: 'info', text: 'x', durationMs: NOTICE_DURATION_MAX_MS + 1 },
    ];
    for (const payload of bad) {
      expect(ServerMessageSchema.safeParse({ type: 'notice', payload, ts: 1 }).success).toBe(false);
    }
    expect(TabletMessageSchema.safeParse({ ...ok }).success).toBe(false);
  });

  it('rejects unknown types, bad payloads and a missing ts', () => {
    expect(TabletMessageSchema.safeParse({ type: 'nope', payload: {}, ts: 1 }).success).toBe(false);
    expect(
      TabletMessageSchema.safeParse({ type: 'view.changed', payload: { view: 'x' }, ts: 1 })
        .success,
    ).toBe(false);
    expect(TabletMessageSchema.safeParse({ type: 'ping', payload: {} }).success).toBe(false);
    expect(
      TabletMessageSchema.safeParse({ type: 'task.add', payload: { title: '  ' }, ts: 1 }).success,
    ).toBe(false);
  });

  it('keeps tablet and agent vocabularies apart', () => {
    const payload = { cpu: { usagePercent: 1 }, memory: { usedBytes: 1, totalBytes: 2 } };
    const metrics = { type: 'agent.metrics', payload, ts: 1 };
    expect(AgentMessageSchema.safeParse(metrics).success).toBe(true);
    expect(AgentMessageSchema.safeParse({ ...metrics, payload: { cpu: 1 } }).success).toBe(false);
    expect(TabletMessageSchema.safeParse(metrics).success).toBe(false);
    expect(inboundSchemaFor('agent')).toBe(AgentMessageSchema);
    expect(inboundSchemaFor('tablet')).toBe(TabletMessageSchema);
  });

  it('builds valid server messages', () => {
    const msg = createMessage('snapshot', { tasks: [] }, 5);
    expect(msg).toEqual({ type: 'snapshot', payload: { tasks: [] }, ts: 5 });
    expect(ServerMessageSchema.safeParse(msg).success).toBe(true);
  });

  it('parseMessage reports the reason and only the type of a bad message', () => {
    const schema = TabletMessageSchema;
    expect(parseMessage(schema, 'not json')).toEqual({ ok: false, reason: 'not_json' });
    expect(parseMessage(schema, raw([1]))).toEqual({ ok: false, reason: 'invalid' });
    expect(parseMessage(schema, raw({ type: 'task.add', payload: {}, ts: 1 }))).toEqual({
      ok: false,
      reason: 'invalid',
      type: 'task.add',
    });
    expect(parseMessage(schema, 'x'.repeat(MAX_MESSAGE_BYTES + 1))).toEqual({
      ok: false,
      reason: 'too_large',
    });
    const good = parseMessage(schema, raw({ type: 'ping', payload: {}, ts: 2 }));
    expect(good.ok && good.message.type).toBe('ping');
  });
});
