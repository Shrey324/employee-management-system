import { EmployeeStatus } from "@prisma/client";
import { z } from "zod";

const employeeStatusSchema = z.enum(EmployeeStatus);
const dateSchema = z.iso.date();

const employeeFieldsSchema = z.object({
  employeeNumber: z.string().trim().min(1).max(50),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  workEmail: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  personalEmail: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((email) => email.toLowerCase())
    .optional(),
  // phone: z.string().trim().min(1).max(32).optional(),
  phone: z.string().trim().regex(/^\d{10}$/, {
      message: "Mobile number must be exactly 10 digits.",
    })
    .optional(),
  address: z.string().trim().min(1).max(500).optional(),
  designation: z.string().trim().min(1).max(100),
  departmentId: z.string().uuid().optional(),
  managerId: z.string().uuid().optional(),
  hireDate: dateSchema,
  employmentEndDate: dateSchema.optional(),
  status: employeeStatusSchema,
});

function validateEmploymentDates(
  employee: {
    hireDate?: string | undefined;
    employmentEndDate?: string | undefined;
  },
  context: z.RefinementCtx,
): void {
  if (
    employee.hireDate &&
    employee.employmentEndDate &&
    employee.employmentEndDate < employee.hireDate
  ) {
    context.addIssue({
      code: "custom",
      path: ["employmentEndDate"],
      message: "Employment end date cannot be earlier than hire date",
    });
  }
}

export const createEmployeeSchema = employeeFieldsSchema
  .extend({
    status: employeeStatusSchema.default(EmployeeStatus.ONBOARDING),
  })
  .superRefine(validateEmploymentDates);

export const updateEmployeeSchema = employeeFieldsSchema.partial().superRefine((employee, context) => {
  if (Object.keys(employee).length === 0) {
    context.addIssue({
      code: "custom",
      message: "At least one field must be provided",
    });
  }

  validateEmploymentDates(employee, context);
});

export const updateMyEmployeeProfileSchema = z
  .object({
    phone: z
      .string()
      .regex(/^\d{10}$/, { message: "Mobile number must be exactly 10 digits." })
      .nullable()
      .optional(),
    address: z.string().trim().min(1).max(500).nullable().optional(),
  })
  .strict()
  .refine((profile) => Object.keys(profile).length > 0, {
    message: "At least one profile field must be provided",
  });

export const employeeIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export const listEmployeesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z
    .string()
    .trim()
    .max(100)
    .transform((search) => search || undefined)
    .optional(),
  departmentId: z.string().uuid().optional(),
  status: employeeStatusSchema.optional(),
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
export type UpdateMyEmployeeProfileInput = z.infer<typeof updateMyEmployeeProfileSchema>;
export type EmployeeIdParams = z.infer<typeof employeeIdParamsSchema>;
export type ListEmployeesQuery = z.infer<typeof listEmployeesQuerySchema>;
