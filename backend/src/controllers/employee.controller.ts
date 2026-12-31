import { EmployeeStatus } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { z, type ZodError } from "zod";
import {
  EmployeeServiceError,
  type EmployeeServiceErrorCode,
  createEmployee as createEmployeeRecord,
  getEmployeeById as findEmployeeById,
  getEmployeeByUserId,
  getEmployeeDesignations as findEmployeeDesignations,
  getEmployees as findEmployees,
  updateEmployee as updateEmployeeRecord,
  updateMyEmployeeProfile as updateMyEmployeeProfileRecord,
  updateEmployeeStatus as updateEmployeeRecordStatus,
} from "../services/employee.service";
import {
  createEmployeeSchema,
  employeeIdParamsSchema,
  listEmployeesQuerySchema,
  updateMyEmployeeProfileSchema,
  updateEmployeeSchema,
} from "../validation/employee.validation";

const employeeStatusSchema = z.object({
  status: z.enum(EmployeeStatus),
}).strict();

const employeeErrorStatus: Record<EmployeeServiceErrorCode, number> = {
  NOT_FOUND: 404,
  DUPLICATE_EMPLOYEE_NUMBER: 409,
  DUPLICATE_WORK_EMAIL: 409,
  DUPLICATE_VALUE: 409,
  INVALID_DEPARTMENT_REFERENCE: 400,
  INVALID_MANAGER_REFERENCE: 400,
  INVALID_REFERENCE: 400,
  INVALID_DATE_RANGE: 400,
  SELF_MANAGER: 400,
  CIRCULAR_MANAGER_RELATIONSHIP: 400,
  CONCURRENT_UPDATE: 409,
  INVALID_PAGINATION: 400,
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
  if (error instanceof EmployeeServiceError) {
    response.status(employeeErrorStatus[error.code]).json({
      error: error.message,
      code: error.code,
    });
    return;
  }
  next(error);
}

export async function getEmployees(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsedQuery = listEmployeesQuerySchema.safeParse(request.query);
  if (!parsedQuery.success) {
    respondWithValidationError(response, parsedQuery.error);
    return;
  }

  try {
    const result = await findEmployees(parsedQuery.data);
    response.status(200).json({
      data: result.employees,
      pagination: result.pagination,
    });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function getEmployeeDesignations(
  _request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const designations = await findEmployeeDesignations();
    response.status(200).json({ data: designations });
  } catch (error) {
    next(error);
  }
}

export async function getEmployeeById(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsedParams = employeeIdParamsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    respondWithValidationError(response, parsedParams.error);
    return;
  }

  try {
    const employee = await findEmployeeById(parsedParams.data.id);
    response.status(200).json({ data: employee });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function getMyEmployeeProfile(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  if (!request.authUser) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }

  try {
    const employee = await getEmployeeByUserId(request.authUser.id);
    response.status(200).json({ data: employee });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function updateMyEmployeeProfile(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const authenticatedUser = request.authUser;
  if (!authenticatedUser) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }

  const parsedBody = updateMyEmployeeProfileSchema.safeParse(request.body);
  if (!parsedBody.success) {
    respondWithValidationError(response, parsedBody.error);
    return;
  }

  try {
    const employee = await updateMyEmployeeProfileRecord(
      authenticatedUser.id,
      parsedBody.data,
    );
    response.status(200).json({ data: employee });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function createEmployee(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsedBody = createEmployeeSchema.safeParse(request.body);
  if (!parsedBody.success) {
    respondWithValidationError(response, parsedBody.error);
    return;
  }

  try {
    const { employee, temporaryPassword } = await createEmployeeRecord(parsedBody.data);
    response.status(201).json({
      data: employee,
      temporaryPassword,
    });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function updateEmployee(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsedParams = employeeIdParamsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    respondWithValidationError(response, parsedParams.error);
    return;
  }

  const parsedBody = updateEmployeeSchema.safeParse(request.body);
  if (!parsedBody.success) {
    respondWithValidationError(response, parsedBody.error);
    return;
  }

  try {
    const employee = await updateEmployeeRecord(parsedParams.data.id, parsedBody.data);
    response.status(200).json({ data: employee });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function updateEmployeeStatus(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsedParams = employeeIdParamsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    respondWithValidationError(response, parsedParams.error);
    return;
  }

  const parsedBody = employeeStatusSchema.safeParse(request.body);
  if (!parsedBody.success) {
    respondWithValidationError(response, parsedBody.error);
    return;
  }

  try {
    const employee = await updateEmployeeRecordStatus(
      parsedParams.data.id,
      parsedBody.data.status,
    );
    response.status(200).json({ data: employee });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}
