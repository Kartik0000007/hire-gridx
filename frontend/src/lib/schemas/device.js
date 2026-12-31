// Device request schema
import { z } from "zod";

export const deviceRequestSchema = z.object({
  maxDevices: z.number().int().min(1).max(10),
});

export type DeviceRequestInput = z.infer<typeof deviceRequestSchema>;