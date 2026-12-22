import { z } from 'zod';
import { ConnectionsSchema } from '../connections/connections.js';
import { AgendaSchema } from '../domain/calendar.js';
import { DeviceActionSchema, DeviceSchema } from '../domain/device.js';
import { PcMetricsSchema } from '../domain/pc.js';
import { TASK_TITLE_MAX, TaskSchema } from '../domain/task.js';
import { SettingsSchema } from '../settings/settings.js';
import { IntegrationStateSchema } from './integration.js';

/**
 * WebSocket contract (docs/architecture.md, "Mensagens do WebSocket").
 * Every message is JSON `{ type, payload, ts }`. The payloads of module data
 * (player, pc, ...) are opaque here: each module epic narrows its own.
 */

/** Largest accepted message, in bytes. Anything bigger is refused. */
export const MAX_MESSAGE_BYTES = 64 * 1024;

export const CLIENT_KINDS = ['tablet', 'agent'] as const;
export type ClientKind = (typeof CLIENT_KINDS)[number];

/** Screens of the tablet tab bar (RF-02). */
export const VIEWS = ['home', 'agenda', 'house', 'pc', 'photos'] as const;
export const ViewSchema = z.enum(VIEWS);
export type View = z.infer<typeof ViewSchema>;

const envelope = <T extends string, P extends z.ZodType>(type: T, payload: P) =>
  z.object({ type: z.literal(type), payload, ts: z.number().int().nonnegative() });

const empty = z.object({}).strict();
const data = z.unknown();

const ping = envelope('ping', empty);
const pong = envelope('pong', empty);

/** Severity of an on-screen notice (RF-04). */
export const NOTICE_LEVELS = ['info', 'success', 'warn', 'error'] as const;
export const NoticeLevelSchema = z.enum(NOTICE_LEVELS);
export type NoticeLevel = z.infer<typeof NoticeLevelSchema>;

/** Limits of a notice: a short sentence, shown for 2 to 30 seconds. */
export const NOTICE_TEXT_MAX = 140;
export const NOTICE_DURATION_MIN_MS = 2_000;
export const NOTICE_DURATION_MAX_MS = 30_000;

/** Toast shown over the screen. `durationMs` is optional: the tablet picks one by level. */
export const NoticePayloadSchema = z.object({
  level: NoticeLevelSchema,
  text: z.string().trim().min(1).max(NOTICE_TEXT_MAX),
  durationMs: z.number().int().min(NOTICE_DURATION_MIN_MS).max(NOTICE_DURATION_MAX_MS).optional(),
});
export type NoticePayload = z.infer<typeof NoticePayloadSchema>;

/**
 * State of the devices integration. Always the whole list, never one device: the tablet keeps
 * only the last message of each type.
 */
export const DevicesStateSchema = IntegrationStateSchema.extend({
  data: z.array(DeviceSchema).nullable(),
});
export type DevicesState = z.infer<typeof DevicesStateSchema>;

/** State of the calendar integration, also in the `snapshot` under `calendar`. */
export const CalendarStateSchema = IntegrationStateSchema.extend({
  data: AgendaSchema.nullable(),
});
export type CalendarState = z.infer<typeof CalendarStateSchema>;

/**
 * State of the tasks, also in the `snapshot` under `tasks`. Always the whole list: the open ones
 * in the order of the user, then the ones done today, the latest first.
 */
export const TasksStateSchema = IntegrationStateSchema.extend({
  data: z.array(TaskSchema).nullable(),
});
export type TasksState = z.infer<typeof TasksStateSchema>;

/**
 * Creates a task. `commandId` is made up by the client, one per intention: sending the same one
 * again never creates a second task. Without it, only the same title in a row is recognised.
 */
export const TaskAddSchema = z.object({
  title: z.string().trim().min(1).max(TASK_TITLE_MAX),
  commandId: z.string().min(8).max(64).optional(),
});
export type TaskAdd = z.infer<typeof TaskAddSchema>;

/** The state wanted, not a switch, so repeating it is harmless. */
export const TaskToggleSchema = z.object({ id: z.string().min(1), done: z.boolean() });
export type TaskToggle = z.infer<typeof TaskToggleSchema>;

/** Server to tablet. */
export const ServerMessageSchema = z.discriminatedUnion('type', [
  envelope('snapshot', z.record(z.string(), z.unknown())),
  envelope('calendar.updated', CalendarStateSchema),
  envelope('tasks.updated', TasksStateSchema),
  envelope('device.updated', DevicesStateSchema),
  envelope('player.updated', data),
  envelope('pc.metrics', data),
  envelope('pc.status', data),
  envelope('settings.updated', SettingsSchema),
  envelope('connections.updated', ConnectionsSchema),
  envelope('notice', NoticePayloadSchema),
  ping,
  pong,
]);

/** Tablet to server. */
export const TabletMessageSchema = z.discriminatedUnion('type', [
  envelope('view.changed', z.object({ view: ViewSchema })),
  envelope('device.command', DeviceActionSchema),
  envelope('task.toggle', TaskToggleSchema),
  envelope('task.add', TaskAddSchema),
  envelope('player.command', z.object({ action: z.enum(['play', 'pause', 'next', 'previous']) })),
  ping,
  pong,
]);

/** Agent (PC) to server. */
export const AgentMessageSchema = z.discriminatedUnion('type', [
  envelope('agent.metrics', PcMetricsSchema),
  ping,
  pong,
]);

export type ServerMessage = z.infer<typeof ServerMessageSchema>;
export type TabletMessage = z.infer<typeof TabletMessageSchema>;
export type AgentMessage = z.infer<typeof AgentMessageSchema>;
export type ServerMessageType = ServerMessage['type'];

/** What the server accepts from a client, by kind. */
export const inboundSchemaFor = (kind: ClientKind) =>
  kind === 'tablet' ? TabletMessageSchema : AgentMessageSchema;

/** Close codes (4000-4999 are free for applications). */
export const WS_CLOSE = {
  invalidMessage: 4400,
  messageTooLarge: 4413,
  pingTimeout: 4408,
} as const;

/** Builds a server message with the current time. */
export const createMessage = <T extends ServerMessageType>(
  type: T,
  payload: Extract<ServerMessage, { type: T }>['payload'],
  ts: number = Date.now(),
): Extract<ServerMessage, { type: T }> =>
  ({ type, payload, ts }) as Extract<ServerMessage, { type: T }>;

export type ParseResult<S extends z.ZodType> =
  | { ok: true; message: z.infer<S> }
  | { ok: false; reason: 'too_large' | 'not_json' | 'invalid'; type?: string };

/** Parses a raw frame: size limit, JSON, then the schema. Never throws. */
export function parseMessage<S extends z.ZodType>(schema: S, raw: string): ParseResult<S> {
  if (new TextEncoder().encode(raw).length > MAX_MESSAGE_BYTES)
    return { ok: false, reason: 'too_large' };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'not_json' };
  }
  const result = schema.safeParse(json);
  if (result.success) return { ok: true, message: result.data };
  const type =
    typeof json === 'object' &&
    json !== null &&
    typeof (json as { type?: unknown }).type === 'string'
      ? (json as { type: string }).type.slice(0, 40)
      : undefined;
  return type === undefined
    ? { ok: false, reason: 'invalid' }
    : { ok: false, reason: 'invalid', type };
}
