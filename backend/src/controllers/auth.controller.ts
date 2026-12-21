import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import {
  changePassword,
  type ChangePasswordFailureCode,
  login,
} from "../services/auth.service";
import {
  changePasswordSchema,
  loginSchema,
} from "../validation/auth.validation";

const changePasswordFailure: Record<
  ChangePasswordFailureCode,
  { status: number; error: string }
> = {
  ACCOUNT_NOT_FOUND: {
    status: 401,
    error: "Account is not authorized",
  },
  INVALID_CURRENT_PASSWORD: {
    status: 401,
    error: "Current password is incorrect",
  },
  PASSWORD_CHANGE_NOT_REQUIRED: {
    status: 409,
    error: "This account does not require a first-login password change",
  },
};

export async function loginController(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const parsedInput = loginSchema.safeParse(request.body);
  if (!parsedInput.success) {
    response.status(400).json({
      error: "Invalid request body",
      details: parsedInput.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await login(parsedInput.data);
    if (!result.success) {
      response.status(401).json({ error: "Invalid email or password" });
      return;
    }

    response.status(200).json({
      accessToken: result.accessToken,
      tokenType: "Bearer",
      expiresIn: env.JWT_ACCESS_TOKEN_EXPIRES_IN,
      user: result.user,
    });
  } catch (error) {
    next(error);
  }
}

export async function changePasswordController(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const authenticatedUser = request.authUser;
  if (!authenticatedUser) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }

  const parsedInput = changePasswordSchema.safeParse(request.body);
  if (!parsedInput.success) {
    response.status(400).json({
      error: "Invalid request body",
      details: parsedInput.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await changePassword(authenticatedUser.id, parsedInput.data);
    if (!result.success) {
      const failure = changePasswordFailure[result.code];
      response.status(failure.status).json({
        error: failure.error,
        code: result.code,
      });
      return;
    }

    response.status(200).json({ message: "Password changed successfully" });
  } catch (error) {
    next(error);
  }
}

export function meController(request: Request, response: Response): void {
  const user = request.authUser;
  if (!user) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }

  response.status(200).json({
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
      ...(user.employeeId ? { employeeId: user.employeeId } : {}),
    },
  });
}
