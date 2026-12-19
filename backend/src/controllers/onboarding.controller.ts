import type { NextFunction, Request, Response } from "express";
import type { ZodError } from "zod";
import {
  getOnboarding as findOnboarding,
  getOnboardingById as findOnboardingById,
  getMyOnboarding as findMyOnboarding,
  OnboardingServiceError,
  type OnboardingServiceErrorCode,
  updateOnboardingTask as updateOnboardingTaskRecord,
} from "../services/onboarding.service";
import {
  listOnboardingQuerySchema,
  onboardingIdParamsSchema,
  onboardingTaskIdParamsSchema,
  updateOnboardingTaskBodySchema,
} from "../validation/onboarding.validation";

const onboardingErrorStatus: Record<OnboardingServiceErrorCode, number> = {
  NOT_FOUND: 404,
  INVALID_PAGINATION: 400,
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
  if (error instanceof OnboardingServiceError) {
    response.status(onboardingErrorStatus[error.code]).json({
      error: error.message,
      code: error.code,
    });
    return;
  }
  next(error);
}

export async function getOnboarding(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsedQuery = listOnboardingQuerySchema.safeParse(request.query);
  if (!parsedQuery.success) {
    respondWithValidationError(response, parsedQuery.error);
    return;
  }

  try {
    const result = await findOnboarding(parsedQuery.data);
    response.status(200).json({
      data: result.records,
      pagination: result.pagination,
    });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function getOnboardingById(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsedParams = onboardingIdParamsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    respondWithValidationError(response, parsedParams.error);
    return;
  }

  try {
    const onboarding = await findOnboardingById(parsedParams.data.id);
    response.status(200).json({ data: onboarding });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function getMyOnboarding(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const authenticatedUser = request.authUser;
  if (!authenticatedUser) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }

  try {
    const onboarding = await findMyOnboarding(authenticatedUser.id);
    response.status(200).json({ data: onboarding });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function updateOnboardingTask(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const actor = request.authUser;
  if (!actor) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }

  const parsedParams = onboardingTaskIdParamsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    respondWithValidationError(response, parsedParams.error);
    return;
  }

  const parsedBody = updateOnboardingTaskBodySchema.safeParse(request.body);
  if (!parsedBody.success) {
    respondWithValidationError(response, parsedBody.error);
    return;
  }

  try {
    const task = await updateOnboardingTaskRecord(
      parsedParams.data.taskId,
      parsedBody.data,
      actor.id,
    );
    response.status(200).json({ data: task });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}
