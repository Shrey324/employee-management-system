import { randomBytes } from "node:crypto";
import {
  AccountStatus,
  ChecklistStatus,
  EmployeeStatus,
  Prisma,
  Role,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";
import type {
  CreateEmployeeInput,
  ListEmployeesQuery,
  UpdateMyEmployeeProfileInput,
  UpdateEmployeeInput,
} from "../validation/employee.validation";

const employeeSelect = {
  id: true,
  employeeNumber: true,
  firstName: true,
  lastName: true,
  workEmail: true,
  personalEmail: true,
  phone: true,
  address: true,
  designation: true,
  hireDate: true,
  employmentEndDate: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  department: {
    select: {
      id: true,
      name: true,
      code: true,
    },
  },
  manager: {
    select: {
      id: true,
      employeeNumber: true,
      firstName: true,
      lastName: true,
      designation: true,
    },
  },
} satisfies Prisma.EmployeeSelect;

export type EmployeeRecord = Prisma.EmployeeGetPayload<{
  select: typeof employeeSelect;
}>;

export interface CreatedEmployeeResult {
  employee: EmployeeRecord;
  temporaryPassword: string;
}

export type EmployeeServiceErrorCode =
  | "NOT_FOUND"
  | "DUPLICATE_EMPLOYEE_NUMBER"
  | "DUPLICATE_WORK_EMAIL"
  | "DUPLICATE_VALUE"
  | "INVALID_DEPARTMENT_REFERENCE"
  | "INVALID_MANAGER_REFERENCE"
  | "INVALID_REFERENCE"
  | "INVALID_DATE_RANGE"
  | "SELF_MANAGER"
  | "CIRCULAR_MANAGER_RELATIONSHIP"
  | "CONCURRENT_UPDATE"
  | "INVALID_PAGINATION";

export class EmployeeServiceError extends Error {
  constructor(
    public readonly code: EmployeeServiceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "EmployeeServiceError";
  }
}

function toDatabaseDate(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

function assertValidDateRange(hireDate: Date, employmentEndDate?: Date | null): void {
  if (employmentEndDate && employmentEndDate < hireDate) {
    throw new EmployeeServiceError(
      "INVALID_DATE_RANGE",
      "Employment end date cannot be earlier than hire date",
    );
  }
}

async function assertDepartmentExists(
  transaction: Prisma.TransactionClient,
  departmentId: string | undefined,
): Promise<string | undefined> {
  if (!departmentId) {
    return undefined;
  }

  const department = await transaction.department.findUnique({
    where: { id: departmentId },
    select: { id: true, code: true },
  });
  if (!department) {
    throw new EmployeeServiceError(
      "INVALID_DEPARTMENT_REFERENCE",
      "The specified department does not exist",
    );
  }
  return department.code;
}

async function assertManagerExists(
  transaction: Prisma.TransactionClient,
  managerId: string | undefined,
  employeeId?: string,
): Promise<void> {
  if (!managerId) {
    return;
  }

  if (employeeId && managerId === employeeId) {
    throw new EmployeeServiceError("SELF_MANAGER", "An employee cannot be their own manager");
  }

  const visitedManagerIds = new Set<string>();
  let currentManagerId: string | null = managerId;

  while (currentManagerId) {
    if (employeeId && currentManagerId === employeeId) {
      throw new EmployeeServiceError(
        "CIRCULAR_MANAGER_RELATIONSHIP",
        "This manager assignment would create a reporting cycle",
      );
    }
    if (visitedManagerIds.has(currentManagerId)) {
      throw new EmployeeServiceError(
        "CIRCULAR_MANAGER_RELATIONSHIP",
        "The manager chain already contains a reporting cycle",
      );
    }
    visitedManagerIds.add(currentManagerId);

    const manager: { id: string; managerId: string | null } | null =
      await transaction.employee.findUnique({
        where: { id: currentManagerId },
        select: { id: true, managerId: true },
      });
    if (!manager) {
      throw new EmployeeServiceError(
        "INVALID_MANAGER_REFERENCE",
        "The specified manager does not exist",
      );
    }

    currentManagerId = employeeId ? manager.managerId : null;
  }
}

async function disableLinkedUserForExitedEmployee(
  transaction: Prisma.TransactionClient,
  userId: string | null,
  status: EmployeeStatus,
): Promise<void> {
  if (status === EmployeeStatus.EXITED && userId) {
    await transaction.user.update({
      where: { id: userId },
      data: { status: AccountStatus.DISABLED },
    });
  }
}

function uniqueConstraintFields(error: Prisma.PrismaClientKnownRequestError): string[] {
  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return target.filter((field): field is string => typeof field === "string");
  }
  return typeof target === "string" ? [target] : [];
}

function rethrowMappedPrismaError(
  error: unknown,
  options: { missingRecordMessage: string; referenceWasUpdated?: boolean },
): never {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    throw error;
  }

  if (error.code === "P2002") {
    const fields = uniqueConstraintFields(error);
    if (fields.some((field) => field.includes("employeeNumber"))) {
      throw new EmployeeServiceError(
        "DUPLICATE_EMPLOYEE_NUMBER",
        "An employee with this employee number already exists",
      );
    }
    if (fields.some((field) => field.toLowerCase().includes("email"))) {
      throw new EmployeeServiceError(
        "DUPLICATE_WORK_EMAIL",
        "An employee with this work email already exists",
      );
    }
    throw new EmployeeServiceError("DUPLICATE_VALUE", "A unique employee field already exists");
  }

  if (error.code === "P2003") {
    throw new EmployeeServiceError(
      "INVALID_REFERENCE",
      "A referenced department or manager no longer exists",
    );
  }

  if (error.code === "P2025") {
    if (options.referenceWasUpdated) {
      throw new EmployeeServiceError(
        "INVALID_REFERENCE",
        "A referenced department or manager does not exist",
      );
    }
    throw new EmployeeServiceError("NOT_FOUND", options.missingRecordMessage);
  }

  if (error.code === "P2034") {
    throw new EmployeeServiceError(
      "CONCURRENT_UPDATE",
      "The employee hierarchy changed concurrently; retry the update",
    );
  }

  throw error;
}

export async function getEmployees(query: ListEmployeesQuery) {
  const skip = (query.page - 1) * query.limit;
  if (!Number.isSafeInteger(skip)) {
    throw new EmployeeServiceError("INVALID_PAGINATION", "The requested page is too large");
  }

  const where: Prisma.EmployeeWhereInput = {
    ...(query.departmentId ? { departmentId: query.departmentId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { employeeNumber: { contains: query.search, mode: "insensitive" } },
            { firstName: { contains: query.search, mode: "insensitive" } },
            { lastName: { contains: query.search, mode: "insensitive" } },
            { workEmail: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [employees, total] = await prisma.$transaction([
    prisma.employee.findMany({
      where,
      select: employeeSelect,
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      skip,
      take: query.limit,
    }),
    prisma.employee.count({ where }),
  ]);

  return {
    employees,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function getEmployeeDesignations(): Promise<string[]> {
  const designationRows = await prisma.employee.findMany({
    distinct: ["designation"],
    select: { designation: true },
    orderBy: { designation: "asc" },
  });

  const uniqueDesignations = new Map<string, string>();
  for (const { designation } of designationRows) {
    const normalizedDesignation = designation.trim();
    if (!normalizedDesignation) continue;

    const normalizedKey = normalizedDesignation.toLocaleLowerCase();
    if (!uniqueDesignations.has(normalizedKey)) {
      uniqueDesignations.set(normalizedKey, normalizedDesignation);
    }
  }

  return [...uniqueDesignations.values()].sort((first, second) =>
    first.localeCompare(second),
  );
}

export async function getEmployeeById(employeeId: string): Promise<EmployeeRecord> {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: employeeSelect,
  });
  if (!employee) {
    throw new EmployeeServiceError("NOT_FOUND", "Employee not found");
  }
  return employee;
}

export async function getEmployeeByUserId(userId: string): Promise<EmployeeRecord> {
  const employee = await prisma.employee.findUnique({
    where: { userId },
    select: employeeSelect,
  });
  if (!employee) {
    throw new EmployeeServiceError("NOT_FOUND", "Employee profile not found");
  }
  return employee;
}

export async function updateMyEmployeeProfile(
  userId: string,
  input: UpdateMyEmployeeProfileInput,
): Promise<EmployeeRecord> {
  try {
    const data: Prisma.EmployeeUpdateInput = {};
    if (input.phone !== undefined) data.phone = input.phone;
    if (input.address !== undefined) data.address = input.address;

    return await prisma.employee.update({
      where: { userId },
      data,
      select: employeeSelect,
    });
  } catch (error) {
    rethrowMappedPrismaError(error, { missingRecordMessage: "Employee profile not found" });
  }
}

export async function createEmployee(
  input: CreateEmployeeInput,
): Promise<CreatedEmployeeResult> {
  const hireDate = toDatabaseDate(input.hireDate);
  const employmentEndDate = input.employmentEndDate
    ? toDatabaseDate(input.employmentEndDate)
    : undefined;
  assertValidDateRange(hireDate, employmentEndDate);

  const temporaryPassword = randomBytes(32).toString("base64url");
  const passwordHash = await bcrypt.hash(temporaryPassword, 12);

  try {
    const employee = await prisma.$transaction(async (transaction) => {
      const departmentCode = await assertDepartmentExists(
        transaction,
        input.departmentId,
      );
      await assertManagerExists(transaction, input.managerId);

      const user = await transaction.user.create({
        data: {
          email: input.workEmail,
          passwordHash,
          mustChangePassword: true,
          role:
            departmentCode?.toUpperCase() === "HR"
              ? Role.HR
              : Role.EMPLOYEE,
          status:
            input.status === EmployeeStatus.EXITED
              ? AccountStatus.DISABLED
              : AccountStatus.ACTIVE,
        },
        select: { id: true },
      });

      const employee = await transaction.employee.create({
        data: {
          employeeNumber: input.employeeNumber,
          firstName: input.firstName,
          lastName: input.lastName,
          workEmail: input.workEmail,
          ...(input.personalEmail !== undefined ? { personalEmail: input.personalEmail } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.address !== undefined ? { address: input.address } : {}),
          designation: input.designation,
          hireDate,
          ...(employmentEndDate ? { employmentEndDate } : {}),
          status: input.status,
          user: { connect: { id: user.id } },
          ...(input.departmentId
            ? { department: { connect: { id: input.departmentId } } }
            : {}),
          ...(input.managerId ? { manager: { connect: { id: input.managerId } } } : {}),
        },
        select: employeeSelect,
      });

      const activeTemplates = await transaction.onboardingTemplate.findMany({
        where: { isActive: true },
        select: { id: true },
        take: 2,
      });
      if (activeTemplates.length === 0) {
        throw new EmployeeServiceError(
          "INVALID_REFERENCE",
          "No active onboarding template is configured; employee creation cannot continue",
        );
      }
      if (activeTemplates.length > 1) {
        throw new EmployeeServiceError(
          "INVALID_REFERENCE",
          "Multiple active onboarding templates are configured; exactly one is required",
        );
      }

      const activeTemplate = activeTemplates[0];
      if (!activeTemplate) {
        throw new EmployeeServiceError(
          "INVALID_REFERENCE",
          "No active onboarding template is configured; employee creation cannot continue",
        );
      }

      const onboarding = await transaction.onboarding.create({
        data: {
          employeeId: employee.id,
          templateId: activeTemplate.id,
          status: ChecklistStatus.IN_PROGRESS,
        },
        select: { id: true },
      });

      const templateTasks = await transaction.onboardingTaskTemplate.findMany({
        where: { templateId: activeTemplate.id },
        select: { id: true },
      });
      if (templateTasks.length > 0) {
        await transaction.onboardingTask.createMany({
          data: templateTasks.map((templateTask) => ({
            onboardingId: onboarding.id,
            templateTaskId: templateTask.id,
            status: ChecklistStatus.PENDING,
          })),
        });
      }

      return employee;
    });
    return { employee, temporaryPassword };
  } catch (error) {
    rethrowMappedPrismaError(error, {
      missingRecordMessage: "A referenced department or manager does not exist",
      referenceWasUpdated: true,
    });
  }
}

export async function updateEmployee(
  employeeId: string,
  input: UpdateEmployeeInput,
): Promise<EmployeeRecord> {
  try {
    return await prisma.$transaction(
      async (transaction) => {
        const existingEmployee = await transaction.employee.findUnique({
          where: { id: employeeId },
          select: {
            id: true,
            hireDate: true,
            employmentEndDate: true,
            userId: true,
          },
        });
        if (!existingEmployee) {
          throw new EmployeeServiceError("NOT_FOUND", "Employee not found");
        }

        const hireDate =
          input.hireDate !== undefined
            ? toDatabaseDate(input.hireDate)
            : existingEmployee.hireDate;
        const employmentEndDate =
          input.employmentEndDate !== undefined
            ? toDatabaseDate(input.employmentEndDate)
            : existingEmployee.employmentEndDate;
        assertValidDateRange(hireDate, employmentEndDate);

        if (input.departmentId !== undefined) {
          await assertDepartmentExists(transaction, input.departmentId);
        }
        if (input.managerId !== undefined) {
          await assertManagerExists(transaction, input.managerId, employeeId);
        }

        const data: Prisma.EmployeeUpdateInput = {};
        if (input.employeeNumber !== undefined) data.employeeNumber = input.employeeNumber;
        if (input.firstName !== undefined) data.firstName = input.firstName;
        if (input.lastName !== undefined) data.lastName = input.lastName;
        if (input.workEmail !== undefined) data.workEmail = input.workEmail;
        if (input.personalEmail !== undefined) data.personalEmail = input.personalEmail;
        if (input.phone !== undefined) data.phone = input.phone;
        if (input.address !== undefined) data.address = input.address;
        if (input.designation !== undefined) data.designation = input.designation;
        if (input.hireDate !== undefined) data.hireDate = hireDate;
        if (input.employmentEndDate !== undefined) data.employmentEndDate = employmentEndDate;
        if (input.status !== undefined) data.status = input.status;
        if (input.departmentId !== undefined) {
          data.department = { connect: { id: input.departmentId } };
        }
        if (input.managerId !== undefined) {
          data.manager = { connect: { id: input.managerId } };
        }

        const updatedEmployee = await transaction.employee.update({
          where: { id: employeeId },
          data,
          select: employeeSelect,
        });
        if (input.status !== undefined) {
          await disableLinkedUserForExitedEmployee(
            transaction,
            existingEmployee.userId,
            input.status,
          );
        }
        return updatedEmployee;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    if (error instanceof EmployeeServiceError) {
      throw error;
    }
    rethrowMappedPrismaError(error, {
      missingRecordMessage: "Employee not found",
      referenceWasUpdated:
        input.departmentId !== undefined || input.managerId !== undefined,
    });
  }
}

export async function updateEmployeeStatus(
  employeeId: string,
  status: EmployeeStatus,
): Promise<EmployeeRecord> {
  try {
    return await prisma.$transaction(
      async (transaction) => {
        const existingEmployee = await transaction.employee.findUnique({
          where: { id: employeeId },
          select: { userId: true },
        });
        if (!existingEmployee) {
          throw new EmployeeServiceError("NOT_FOUND", "Employee not found");
        }

        const updatedEmployee = await transaction.employee.update({
          where: { id: employeeId },
          data: { status },
          select: employeeSelect,
        });
        await disableLinkedUserForExitedEmployee(
          transaction,
          existingEmployee.userId,
          status,
        );
        return updatedEmployee;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    if (error instanceof EmployeeServiceError) {
      throw error;
    }
    rethrowMappedPrismaError(error, { missingRecordMessage: "Employee not found" });
  }
}
