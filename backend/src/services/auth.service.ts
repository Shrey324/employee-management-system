import { randomBytes } from "node:crypto";
import {
  AccountStatus,
  EmployeeStatus,
  Prisma,
  type Role,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { prisma } from "../lib/prisma";
import type {
  ChangePasswordInput,
  LoginInput,
} from "../validation/auth.validation";

const failedAttemptLimit = 5;
const lockoutDurationMs = 15 * 60 * 1000;
const passwordHashRounds = 12;

let dummyPasswordHash: Promise<string> | undefined;

function getDummyPasswordHash(): Promise<string> {
  dummyPasswordHash ??= bcrypt.hash(randomBytes(32).toString("hex"), passwordHashRounds);
  return dummyPasswordHash;
}

async function recordFailedLogin(userId: string): Promise<void> {
  const now = new Date();
  const lockedUntil = new Date(now.getTime() + lockoutDurationMs);

  await prisma.$executeRaw`
    UPDATE "User"
    SET
      "failedLoginAttempts" = CASE
        WHEN "lockedUntil" IS NOT NULL AND "lockedUntil" <= ${now} THEN 1
        ELSE "failedLoginAttempts" + 1
      END,
      "lockedUntil" = CASE
        WHEN "lockedUntil" IS NOT NULL AND "lockedUntil" <= ${now} THEN NULL
        WHEN "failedLoginAttempts" >= ${failedAttemptLimit - 1} THEN ${lockedUntil}
        ELSE "lockedUntil"
      END,
      "updatedAt" = ${now}
    WHERE "id" = ${userId}::uuid
  `;
}

interface LoginUser {
  id: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
  employeeId?: string;
}

export type LoginResult =
  | { success: false }
  | { success: true; accessToken: string; user: LoginUser };

export async function login(input: LoginInput): Promise<LoginResult> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: {
      id: true,
      email: true,
      passwordHash: true,
      mustChangePassword: true,
      role: true,
      status: true,
      lockedUntil: true,
      employee: {
        select: {
          id: true,
          status: true,
        },
      },
    },
  });

  if (!user) {
    await bcrypt.compare(input.password, await getDummyPasswordHash());
    return { success: false };
  }

  const now = new Date();
  const isLocked = user.lockedUntil !== null && user.lockedUntil > now;
  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);

  if (!passwordMatches) {
    if (!isLocked) {
      await recordFailedLogin(user.id);
    }
    return { success: false };
  }

  if (
    isLocked ||
    user.status !== AccountStatus.ACTIVE ||
    user.employee?.status === EmployeeStatus.EXITED
  ) {
    return { success: false };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: now,
    },
  });

  const accessToken = jwt.sign(
    {},
    env.JWT_SECRET,
    {
      subject: user.id,
      expiresIn: env.JWT_ACCESS_TOKEN_EXPIRES_IN,
      algorithm: "HS256",
    },
  );
  const safeUser: LoginUser = {
    id: user.id,
    email: user.email,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    ...(user.employee ? { employeeId: user.employee.id } : {}),
  };

  return { success: true, accessToken, user: safeUser };
}

export async function findAuthenticatedUser(userId: string) {
  try {
    return await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        mustChangePassword: true,
        employee: {
          select: {
            id: true,
            status: true,
          },
        },
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2023") {
      return null;
    }
    throw error;
  }
}

export type ChangePasswordFailureCode =
  | "ACCOUNT_NOT_FOUND"
  | "INVALID_CURRENT_PASSWORD"
  | "PASSWORD_CHANGE_NOT_REQUIRED";

export type ChangePasswordResult =
  | { success: true }
  | { success: false; code: ChangePasswordFailureCode };

export async function changePassword(
  userId: string,
  input: ChangePasswordInput,
): Promise<ChangePasswordResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      passwordHash: true,
      mustChangePassword: true,
    },
  });

  if (!user) {
    return { success: false, code: "ACCOUNT_NOT_FOUND" };
  }
  if (!user.mustChangePassword) {
    return { success: false, code: "PASSWORD_CHANGE_NOT_REQUIRED" };
  }

  const currentPasswordMatches = await bcrypt.compare(
    input.currentPassword,
    user.passwordHash,
  );
  if (!currentPasswordMatches) {
    return { success: false, code: "INVALID_CURRENT_PASSWORD" };
  }

  const passwordHash = await bcrypt.hash(input.newPassword, passwordHashRounds);
  const updateResult = await prisma.user.updateMany({
    where: {
      id: userId,
      mustChangePassword: true,
      passwordHash: user.passwordHash,
    },
    data: {
      passwordHash,
      mustChangePassword: false,
    },
  });

  if (updateResult.count !== 1) {
    return { success: false, code: "PASSWORD_CHANGE_NOT_REQUIRED" };
  }

  return { success: true };
}
