import { AttendanceStatus } from "@prisma/client";
import { z } from "zod";

const attendanceStatusSchema = z.enum(AttendanceStatus);
const dateSchema = z.iso.date();

export const selfServiceAttendanceBodySchema = z.object({}).strict();

const commonAttendanceQueryFields = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  workDate: dateSchema.optional(),
  fromDate: dateSchema.optional(),
  toDate: dateSchema.optional(),
  status: attendanceStatusSchema.optional(),
};

function validateDateRange(
  query: { fromDate?: string | undefined; toDate?: string | undefined },
  context: z.RefinementCtx,
): void {
  if (query.fromDate && query.toDate && query.fromDate > query.toDate) {
    context.addIssue({
      code: "custom",
      path: ["toDate"],
      message: "toDate cannot be earlier than fromDate",
    });
  }
}

export const listAttendanceQuerySchema = z
  .object({
    ...commonAttendanceQueryFields,
    employeeId: z.string().uuid().optional(),
  })
  .strict()
  .superRefine(validateDateRange);

export const myAttendanceQuerySchema = z
  .object(commonAttendanceQueryFields)
  .strict()
  .superRefine(validateDateRange);

export const attendanceIdParamsSchema = z
  .object({
    id: z.string().uuid(),
  })
  .strict();

export const createAttendanceBodySchema = z
  .object({
    employeeId: z.string().uuid(),
    workDate: dateSchema,
    status: attendanceStatusSchema,
    checkIn: z.iso.datetime({ offset: true }).optional(),
    checkOut: z.iso.datetime({ offset: true }).optional(),
    policyId: z.string().uuid().optional(),
    note: z.string().trim().max(1000).optional(),
  })
  .strict()
  .superRefine((body, context) => {
    if (body.checkOut && !body.checkIn) {
      context.addIssue({
        code: "custom",
        path: ["checkIn"],
        message: "checkIn is required when checkOut is provided",
      });
      return;
    }

    if (
      body.checkIn &&
      body.checkOut &&
      new Date(body.checkOut).getTime() <= new Date(body.checkIn).getTime()
    ) {
      context.addIssue({
        code: "custom",
        path: ["checkOut"],
        message: "checkOut must be later than checkIn",
      });
    }
  });

export const updateAttendanceBodySchema = z
  .object({
    status: attendanceStatusSchema.optional(),
    checkIn: z.iso.datetime({ offset: true }).nullable().optional(),
    checkOut: z.iso.datetime({ offset: true }).nullable().optional(),
    reason: z.string().trim().min(1).max(1000),
  })
  .strict()
  .superRefine((body, context) => {
    if (
      body.checkIn === null &&
      typeof body.checkOut === "string"
    ) {
      context.addIssue({
        code: "custom",
        path: ["checkIn"],
        message: "checkIn cannot be cleared while checkOut is provided",
      });
    }

    if (
      typeof body.checkIn === "string" &&
      typeof body.checkOut === "string" &&
      new Date(body.checkOut).getTime() <= new Date(body.checkIn).getTime()
    ) {
      context.addIssue({
        code: "custom",
        path: ["checkOut"],
        message: "checkOut must be later than checkIn",
      });
    }

    if (
      body.status === undefined &&
      body.checkIn === undefined &&
      body.checkOut === undefined
    ) {
      context.addIssue({
        code: "custom",
        path: [],
        message: "At least one attendance field must be provided",
      });
    }
  });

export type ListAttendanceQuery = z.infer<typeof listAttendanceQuerySchema>;
export type MyAttendanceQuery = z.infer<typeof myAttendanceQuerySchema>;
export type AttendanceIdParams = z.infer<typeof attendanceIdParamsSchema>;
export type CreateAttendanceInput = z.infer<typeof createAttendanceBodySchema>;
export type UpdateAttendanceInput = z.infer<typeof updateAttendanceBodySchema>;
