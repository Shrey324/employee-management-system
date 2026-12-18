import { AccountStatus, EmployeeStatus, Role } from "@prisma/client";
import type { RequestHandler } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env";
import { findAuthenticatedUser } from "../services/auth.service";

const tokenSubjectSchema = z.string().uuid();

function sendUnauthorized(response: Parameters<RequestHandler>[1], error: string): void {
  response.status(401).json({ error });
}

export const authenticate: RequestHandler = async (request, response, next) => {
  const authorization = request.get("authorization");
  const match = authorization?.match(/^Bearer\s+(\S+)$/i);
  if (!match?.[1]) {
    sendUnauthorized(response, "Bearer access token required");
    return;
  }

  let payload: string | JwtPayload;
  try {
    payload = jwt.verify(match[1], env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch (error) {
    sendUnauthorized(
      response,
      error instanceof jwt.TokenExpiredError ? "Access token expired" : "Invalid access token",
    );
    return;
  }

  const subject = typeof payload === "string" ? null : tokenSubjectSchema.safeParse(payload.sub);
  if (!subject || !subject.success) {
    sendUnauthorized(response, "Invalid access token");
    return;
  }

  try {
    const user = await findAuthenticatedUser(subject.data);
    if (
      !user ||
      user.status !== AccountStatus.ACTIVE ||
      user.employee?.status === EmployeeStatus.EXITED
    ) {
      sendUnauthorized(response, "Account is not authorized");
      return;
    }

    request.authUser = {
      id: user.id,
      email: user.email,
      role: user.role,
      ...(user.employee ? { employeeId: user.employee.id } : {}),
    };
    next();
  } catch (error) {
    next(error);
  }
};

export function requireRoles(...allowedRoles: Role[]): RequestHandler {
  return (request, response, next) => {
    if (!request.authUser) {
      sendUnauthorized(response, "Authentication required");
      return;
    }

    if (!allowedRoles.includes(request.authUser.role)) {
      response.status(403).json({ error: "Insufficient permissions" });
      return;
    }

    next();
  };
}
