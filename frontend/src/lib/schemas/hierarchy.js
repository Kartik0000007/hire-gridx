// Hierarchy node schema
import { z } from "zod";

export const hierarchyNodeSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  type: z.enum(["root", "general_branch", "general_subject", "general_topic", "module"]),
  parentId: z.string().uuid().optional(),
  isPremium: z.boolean().default(false),
  sellType: z.enum(["pack", "subscription", "one_time"]).optional(),
  accessType: z.enum(["free", "premium_only"]).optional(),
});

export type HierarchyNodeInput = z.infer<typeof hierarchyNodeSchema>;