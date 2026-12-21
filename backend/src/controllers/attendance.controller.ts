import type { NextFunction, Request, Response } from "express";
import type { ZodError } from "zod";
import {
  AttendanceServiceError,
  type AttendanceServiceErrorCode,
  checkInEmployee as checkInEmployeeRecord,
  checkOutEmployee as checkOutEmployeeRecord,
  createAttendance as createAttendanceRecord,
  getAttendance as findAttendance,
  getAttendanceById as findAttendanceById,
  getMyAttendance as findMyAttendance,
  updateAttendance as updateAttendanceRecord,
} from "../services/attendance.service";
import {
  attendanceIdParamsSchema,
  createAttendanceBodySchema,
  listAttendanceQuerySchema,
  myAttendanceQuerySchema,
  updateAttendanceBodySchema,
  selfServiceAttendanceBodySchema,
} from "../validation/attendance.validation";

const attendanceErrorStatus: Record<AttendanceServiceErrorCode, number> = {
  NOT_FOUND: 404,
  EMPLOYEE_PROFILE_NOT_FOUND: 404,
  INVALID_PAGINATION: 400,
  EMPLOYEE_NOT_FOUND: 404,
  ATTENDANCE_POLICY_NOT_FOUND: 404,
  ATTENDANCE_POLICY_NOT_EFFECTIVE: 400,
  DUPLICATE_ATTENDANCE: 409,
  INVALID_ATTENDANCE_TIME: 400,
  CHECK_IN_REQUIRED: 409,
  ALREADY_CHECKED_OUT: 409,
};

function respondWithValidationError(response: Response, error: ZodError): void {
  response.status(400).json({
    error: "Invalid request",
    details: error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  });
}

function forwardOrRespondWithServiceError(
  error: unknown,
  response: Response,
  next: NextFunction,
): void {
  if (error instanceof AttendanceServiceError) {
    response.status(attendanceErrorStatus[error.code]).json({
      error: error.message,
      code: error.code,
    });
    return;
  }
  next(error);
}

export async function createAttendance(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsedBody = createAttendanceBodySchema.safeParse(request.body);
  if (!parsedBody.success) {
    respondWithValidationError(response, parsedBody.error);
    return;
  }

  try {
    const attendance = await createAttendanceRecord(parsedBody.data);
    response.status(201).json({ data: attendance });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function checkIn(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const authenticatedUser = request.authUser;
  if (!authenticatedUser) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }

  const parsedBody = selfServiceAttendanceBodySchema.safeParse(request.body ?? {});
  if (!parsedBody.success) {
    respondWithValidationError(response, parsedBody.error);
    return;
  }

  try {
    const attendance = await checkInEmployeeRecord(authenticatedUser.id);
    response.status(201).json({ data: attendance });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function checkOut(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const authenticatedUser = request.authUser;
  if (!authenticatedUser) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }

  const parsedBody = selfServiceAttendanceBodySchema.safeParse(request.body ?? {});
  if (!parsedBody.success) {
    respondWithValidationError(response, parsedBody.error);
    return;
  }

  try {
    const attendance = await checkOutEmployeeRecord(authenticatedUser.id);
    response.status(200).json({ data: attendance });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function getAttendance(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsedQuery = listAttendanceQuerySchema.safeParse(request.query);
  if (!parsedQuery.success) {
    respondWithValidationError(response, parsedQuery.error);
    return;
  }

  try {
    const result = await findAttendance(parsedQuery.data);
    response.status(200).json({
      data: result.records,
      pagination: result.pagination,
    });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function getMyAttendance(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  if (!request.authUser) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }

  const parsedQuery = myAttendanceQuerySchema.safeParse(request.query);
  if (!parsedQuery.success) {
    respondWithValidationError(response, parsedQuery.error);
    return;
  }

  try {
    const result = await findMyAttendance(request.authUser.id, parsedQuery.data);
    response.status(200).json({
      data: result.records,
      pagination: result.pagination,
    });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function getAttendanceById(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsedParams = attendanceIdParamsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    respondWithValidationError(response, parsedParams.error);
    return;
  }

  try {
    const attendance = await findAttendanceById(parsedParams.data.id);
    response.status(200).json({ data: attendance });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function updateAttendance(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const actor = request.authUser;
  if (!actor) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }

  const parsedParams = attendanceIdParamsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    respondWithValidationError(response, parsedParams.error);
    return;
  }

  const parsedBody = updateAttendanceBodySchema.safeParse(request.body);
  if (!parsedBody.success) {
    respondWithValidationError(response, parsedBody.error);
    return;
  }

  try {
    const attendance = await updateAttendanceRecord(
      parsedParams.data.id,
      parsedBody.data,
      { id: actor.id, email: actor.email },
    );
    response.status(200).json({ data: attendance });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}
