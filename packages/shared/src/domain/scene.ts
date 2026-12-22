import { z } from 'zod';
import { DeviceActionSchema } from './device.js';

/** Ids of the scenes every database starts with (RF-51). The user may rename or remove them. */
export const INITIAL_SCENE_IDS = ['work', 'play', 'relax', 'all-off'] as const;
export type InitialSceneId = (typeof INITIAL_SCENE_IDS)[number];

/** A named list of commands. No actions means the scene has not been set up yet. */
export const SceneSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1),
  actions: z.array(DeviceActionSchema),
});
export type Scene = z.infer<typeof SceneSchema>;
