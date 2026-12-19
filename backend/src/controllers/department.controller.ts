import type { NextFunction, Request, Response } from "express";
import { z, type ZodError } from "zod";
import {
  createDepartment as createDepartmentRecord,
  deleteDepartment as deleteDepartmentRecord,
  DepartmentServiceError,
  type DepartmentServiceErrorCode,
  getDepartmentById as findDepartmentById,
  getDepartments as findDepartments,
  updateDepartment as updateDepartmentRecord,
} from "../services/department.service";
import {
  createDepartmentSchema,
  departmentIdParamsSchema,
  updateDepartmentSchema,
} from "../validation/department.validation";

const departmentErrorStatus: Record<DepartmentServiceErrorCode, number> = {
  NOT_FOUND: 404,
  DUPLICATE_NAME: 409,
  DUPLICATE_CODE: 409,
  DUPLICATE_VALUE: 409,
  DEPARTMENT_IN_USE: 409,
  CONCURRENT_UPDATE: 409,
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
  if (error instanceof DepartmentServiceError) {
    response.status(departmentErrorStatus[error.code]).json({
      error: error.message,
      code: error.code,
    });
    return;
  }
  next(error);
}

export async function getDepartments(
  _request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const departments = await findDepartments();
    response.status(200).json({ data: departments });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function getDepartmentById(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsedParams = departmentIdParamsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    respondWithValidationError(response, parsedParams.error);
    return;
  }

  try {
    const department = await findDepartmentById(parsedParams.data.id);
    response.status(200).json({ data: department });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function createDepartment(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsedBody = createDepartmentSchema.safeParse(request.body);
  if (!parsedBody.success) {
    respondWithValidationError(response, parsedBody.error);
    return;
  }

  try {
    const department = await createDepartmentRecord(parsedBody.data);
    response.status(201).json({ data: department });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function updateDepartment(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsedParams = departmentIdParamsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    respondWithValidationError(response, parsedParams.error);
    return;
  }

  const parsedBody = updateDepartmentSchema.safeParse(request.body);
  if (!parsedBody.success) {
    respondWithValidationError(response, parsedBody.error);
    return;
  }

  try {
    const department = await updateDepartmentRecord(
      parsedParams.data.id,
      parsedBody.data,
    );
    response.status(200).json({ data: department });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function deleteDepartment(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsedParams = departmentIdParamsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    respondWithValidationError(response, parsedParams.error);
    return;
  }

  try {
    const department = await deleteDepartmentRecord(parsedParams.data.id);
    response.status(200).json({ data: department });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}
