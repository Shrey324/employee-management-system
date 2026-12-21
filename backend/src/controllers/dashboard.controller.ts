import type { NextFunction, Request, Response } from "express";
import {
  DashboardServiceError,
  type DashboardServiceErrorCode,
  getDashboardSummary as findDashboardSummary,
} from "../services/dashboard.service";

const dashboardErrorStatus: Record<DashboardServiceErrorCode, number> = {
  EMPLOYEE_PROFILE_NOT_FOUND: 404,
};

function forwardOrRespondWithServiceError(
  error: unknown,
  response: Response,
  next: NextFunction,
): void {
  if (error instanceof DashboardServiceError) {
    response.status(dashboardErrorStatus[error.code]).json({
      error: error.message,
      code: error.code,
    });
    return;
  }
  next(error);
}

export async function getDashboardSummary(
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
    const summary = await findDashboardSummary(
      authenticatedUser.id,
      authenticatedUser.role,
    );
    response.status(200).json({ data: summary });
  } catch (error) {
    forwardOrRespondWithServiceError(error, response, next);
  }
}
