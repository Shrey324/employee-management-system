import { createReadStream } from "node:fs";
import type { NextFunction, Request, Response } from "express";
import type { ZodError } from "zod";
import {
  getOnboardingDocuments as findOnboardingDocuments,
  getOnboarding as findOnboarding,
  getOnboardingById as findOnboardingById,
  getOnboardingDocumentForDownload as findOnboardingDocumentForDownload,
  getMyOnboardingDocuments as findMyOnboardingDocuments,
  getMyOnboarding as findMyOnboarding,
  OnboardingServiceError,
  type OnboardingServiceErrorCode,
  createMyOnboardingDocument as createMyOnboardingDocumentRecord,
  reviewOnboardingDocument as reviewOnboardingDocumentRecord,
  updateOnboardingTask as updateOnboardingTaskRecord,
} from "../services/onboarding.service";
import {
  onboardingDocumentIdParamsSchema,
  listOnboardingQuerySchema,
  onboardingIdParamsSchema,
  onboardingTaskIdParamsSchema,
  reviewOnboardingDocumentBodySchema,
  updateOnboardingTaskBodySchema,
} from "../validation/onboarding.validation";

const onboardingErrorStatus: Record<OnboardingServiceErrorCode, number> = {
  NOT_FOUND: 404,
  INVALID_PAGINATION: 400,
  CONCURRENT_UPDATE: 409,
  UNSUPPORTED_DOCUMENT_TYPE: 415,
  DOCUMENT_ALREADY_REVIEWED: 409,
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

export async function uploadMyOnboardingDocument(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const authenticatedUser = request.authUser;
  if (!authenticatedUser) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }

  const file = request.file;
  if (!file) {
    response.status(400).json({ error: "A file with the field name 'file' is required" });
    return;
  }

  try {
    const document = await createMyOnboardingDocumentRecord(authenticatedUser.id, {
      fileName: file.originalname,
      mimeType: file.mimetype,
      fileSizeBytes: file.size,
      content: file.buffer,
    });
    response.status(201).json({
      data: {
        ...document,
        fileSizeBytes: Number(document.fileSizeBytes),
      },
    });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function getMyOnboardingDocuments(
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
    const documents = await findMyOnboardingDocuments(authenticatedUser.id);
    response.status(200).json({
      data: documents.map((document) => ({
        ...document,
        fileSizeBytes: Number(document.fileSizeBytes),
      })),
    });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function getOnboardingDocuments(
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
    const documents = await findOnboardingDocuments(parsedParams.data.id);
    response.status(200).json({
      data: documents.map((document) => ({
        ...document,
        fileSizeBytes: Number(document.fileSizeBytes),
      })),
    });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}

export async function downloadOnboardingDocument(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsedParams = onboardingDocumentIdParamsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    respondWithValidationError(response, parsedParams.error);
    return;
  }

  let document: Awaited<ReturnType<typeof findOnboardingDocumentForDownload>>;
  try {
    document = await findOnboardingDocumentForDownload(parsedParams.data.documentId);
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
    return;
  }

  const fileStream = createReadStream(document.filePath);
  fileStream.on("error", (error: NodeJS.ErrnoException) => {
    if (response.headersSent) {
      response.destroy(error);
      return;
    }
    if (error.code === "ENOENT") {
      response.status(404).json({ error: "Onboarding document file not found" });
      return;
    }
    next(error);
  });

  response.attachment(document.fileName);
  response.type(document.mimeType);
  fileStream.pipe(response);
}

export async function reviewOnboardingDocument(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const reviewer = request.authUser;
  if (!reviewer) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }

  const parsedParams = onboardingDocumentIdParamsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    respondWithValidationError(response, parsedParams.error);
    return;
  }

  const parsedBody = reviewOnboardingDocumentBodySchema.safeParse(request.body);
  if (!parsedBody.success) {
    respondWithValidationError(response, parsedBody.error);
    return;
  }

  try {
    const document = await reviewOnboardingDocumentRecord(
      parsedParams.data.documentId,
      reviewer.id,
      parsedBody.data,
    );
    response.status(200).json({
      data: {
        ...document,
        fileSizeBytes: Number(document.fileSizeBytes),
      },
    });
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
