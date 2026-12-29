import { z } from 'zod';

export const geocodeRequestSchema = z.object({
  address: z.string().trim().min(2).max(300),
}).strict();

export const reverseGeocodeRequestSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
}).strict();