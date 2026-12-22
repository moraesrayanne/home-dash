import { z } from 'zod';

/** Longest title the panel sends and shows. */
export const TASK_TITLE_MAX = 500;

/** One to-do item. `due` is a plain date (`YYYY-MM-DD`): tasks have no time of day. */
export const TaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  done: z.boolean(),
  due: z.iso.date().optional(),
});

export type Task = z.infer<typeof TaskSchema>;
