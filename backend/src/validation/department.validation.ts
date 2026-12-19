import { z } from "zod";

const departmentFieldsSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    code: z
      .string()
      .trim()
      .min(1)
      .max(20)
      .transform((code) => code.toUpperCase()),
    description: z.string().trim().min(1).max(500).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const createDepartmentSchema = departmentFieldsSchema;

export const updateDepartmentSchema = departmentFieldsSchema
  .partial()
  .refine((department) => Object.keys(department).length > 0, {
    message: "At least one field must be provided",
  });

export const departmentIdParamsSchema = z
  .object({
    id: z.string().uuid(),
  })
  .strict();

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;
