import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import type {
  CreateDepartmentInput,
  UpdateDepartmentInput,
} from "../validation/department.validation";

const departmentSelect = {
  id: true,
  name: true,
  code: true,
  description: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.DepartmentSelect;

const departmentDetailsSelect = {
  ...departmentSelect,
  employees: {
    select: {
      id: true,
      employeeNumber: true,
      firstName: true,
      lastName: true,
      workEmail: true,
      designation: true,
      status: true,
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  },
  _count: {
    select: { employees: true },
  },
} satisfies Prisma.DepartmentSelect;

export type DepartmentRecord = Prisma.DepartmentGetPayload<{
  select: typeof departmentSelect;
}>;

type DepartmentDetailsQuery = Prisma.DepartmentGetPayload<{
  select: typeof departmentDetailsSelect;
}>;

export type DepartmentDetailsRecord = Omit<DepartmentDetailsQuery, "_count"> & {
  employeeCount: number;
};

export type DepartmentServiceErrorCode =
  | "NOT_FOUND"
  | "DUPLICATE_NAME"
  | "DUPLICATE_CODE"
  | "DUPLICATE_VALUE"
  | "DEPARTMENT_IN_USE"
  | "CONCURRENT_UPDATE";

export class DepartmentServiceError extends Error {
  constructor(
    public readonly code: DepartmentServiceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DepartmentServiceError";
  }
}

function uniqueConstraintFields(error: Prisma.PrismaClientKnownRequestError): string[] {
  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return target.filter((field): field is string => typeof field === "string");
  }
  return typeof target === "string" ? [target] : [];
}

function rethrowMappedPrismaError(error: unknown): never {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    throw error;
  }

  if (error.code === "P2002") {
    const fields = uniqueConstraintFields(error);
    if (fields.some((field) => field.includes("name"))) {
      throw new DepartmentServiceError(
        "DUPLICATE_NAME",
        "A department with this name already exists",
      );
    }
    if (fields.some((field) => field.includes("code"))) {
      throw new DepartmentServiceError(
        "DUPLICATE_CODE",
        "A department with this code already exists",
      );
    }
    throw new DepartmentServiceError("DUPLICATE_VALUE", "A unique department field already exists");
  }

  if (error.code === "P2003") {
    throw new DepartmentServiceError(
      "DEPARTMENT_IN_USE",
      "This department cannot be deleted while employees are assigned to it",
    );
  }

  if (error.code === "P2025") {
    throw new DepartmentServiceError("NOT_FOUND", "Department not found");
  }

  if (error.code === "P2034") {
    throw new DepartmentServiceError(
      "CONCURRENT_UPDATE",
      "The department changed concurrently; retry the request",
    );
  }

  throw error;
}

async function assertUniqueValues(
  transaction: Prisma.TransactionClient,
  input: { name?: string; code?: string },
  departmentId?: string,
): Promise<void> {
  if (input.name !== undefined) {
    const existing = await transaction.department.findFirst({
      where: {
        name: { equals: input.name, mode: "insensitive" },
        ...(departmentId ? { id: { not: departmentId } } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      throw new DepartmentServiceError(
        "DUPLICATE_NAME",
        "A department with this name already exists",
      );
    }
  }

  if (input.code !== undefined) {
    const existing = await transaction.department.findFirst({
      where: {
        code: { equals: input.code, mode: "insensitive" },
        ...(departmentId ? { id: { not: departmentId } } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      throw new DepartmentServiceError(
        "DUPLICATE_CODE",
        "A department with this code already exists",
      );
    }
  }
}

export async function getDepartments(): Promise<DepartmentRecord[]> {
  return prisma.department.findMany({
    select: departmentSelect,
    orderBy: { name: "asc" },
  });
}

export async function getDepartmentById(
  departmentId: string,
): Promise<DepartmentDetailsRecord> {
  const department = await prisma.department.findUnique({
    where: { id: departmentId },
    select: departmentDetailsSelect,
  });
  if (!department) {
    throw new DepartmentServiceError("NOT_FOUND", "Department not found");
  }

  const { _count, ...departmentDetails } = department;
  return {
    ...departmentDetails,
    employeeCount: _count.employees,
  };
}

export async function createDepartment(
  input: CreateDepartmentInput,
): Promise<DepartmentRecord> {
  try {
    return await prisma.$transaction(
      async (transaction) => {
        await assertUniqueValues(transaction, input);
        return transaction.department.create({
          data: {
            name: input.name,
            code: input.code,
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          },
          select: departmentSelect,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    rethrowMappedPrismaError(error);
  }
}

export async function updateDepartment(
  departmentId: string,
  input: UpdateDepartmentInput,
): Promise<DepartmentRecord> {
  try {
    return await prisma.$transaction(
      async (transaction) => {
        const existing = await transaction.department.findUnique({
          where: { id: departmentId },
          select: { id: true },
        });
        if (!existing) {
          throw new DepartmentServiceError("NOT_FOUND", "Department not found");
        }

        await assertUniqueValues(
          transaction,
          {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.code !== undefined ? { code: input.code } : {}),
          },
          departmentId,
        );
        return transaction.department.update({
          where: { id: departmentId },
          data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.code !== undefined ? { code: input.code } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          },
          select: departmentSelect,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    rethrowMappedPrismaError(error);
  }
}

export async function deleteDepartment(departmentId: string): Promise<DepartmentRecord> {
  try {
    return await prisma.department.delete({
      where: { id: departmentId },
      select: departmentSelect,
    });
  } catch (error) {
    rethrowMappedPrismaError(error);
  }
}
