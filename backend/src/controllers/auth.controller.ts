import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { login } from "../services/auth.service";
import { loginSchema } from "../validation/auth.validation";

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
      ...(user.employeeId ? { employeeId: user.employeeId } : {}),
    },
  });
}
