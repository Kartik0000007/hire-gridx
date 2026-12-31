// Exam submission schema
import { z } from "zod";

export const attemptSubmitSchema = z.object({
  attemptId: z.string().min(1, "Attempt ID is required"),
  answers: z.record(
    z.string().min(1, "Answer must not be empty"),
    z.string().min(1, "Answer must not be empty")
  ),
  bypassConfirm: z.boolean().optional(),
});

export type AttemptSubmitInput = z.infer<typeof attemptSubmitSchema>;