import { ChecklistStatus } from "@prisma/client";
import { z } from "zod";

const checklistStatusSchema = z.enum(ChecklistStatus);

export const listOnboardingQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().min(1).max(100).optional(),
    status: checklistStatusSchema.optional(),
  })
  .strict();

export const onboardingIdParamsSchema = z
  .object({
    id: z.string().uuid(),
  })
  .strict();

export const onboardingTaskIdParamsSchema = z
  .object({
    taskId: z.string().uuid(),
  })
  .strict();

export const onboardingDocumentIdParamsSchema = z
  .object({
    documentId: z.string().uuid(),
  })
  .strict();

export const reviewOnboardingDocumentBodySchema = z
  .object({
    status: z.enum(["APPROVED", "REJECTED"]),
    reviewNote: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const updateOnboardingTaskBodySchema = z
  .object({
    status: checklistStatusSchema.optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict()
  .refine((body) => body.status !== undefined || body.notes !== undefined, {
    message: "At least one task field must be provided",
  });

export type ListOnboardingQuery = z.infer<typeof listOnboardingQuerySchema>;
export type UpdateOnboardingTaskInput = z.infer<typeof updateOnboardingTaskBodySchema>;
export type ReviewOnboardingDocumentInput = z.infer<
  typeof reviewOnboardingDocumentBodySchema
>;
