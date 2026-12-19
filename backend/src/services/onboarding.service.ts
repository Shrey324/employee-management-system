import { ChecklistStatus, Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import type {
  ListOnboardingQuery,
  UpdateOnboardingTaskInput,
} from "../validation/onboarding.validation";

const onboardingListSelect = {
  id: true,
  status: true,
  startedAt: true,
  completedAt: true,
  employee: {
    select: {
      employeeNumber: true,
      firstName: true,
      lastName: true,
      department: {
        select: { name: true },
      },
    },
  },
  template: {
    select: { name: true },
  },
} satisfies Prisma.OnboardingSelect;

const onboardingDetailSelect = {
  id: true,
  status: true,
  startedAt: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
  employee: {
    select: {
      id: true,
      employeeNumber: true,
      firstName: true,
      lastName: true,
      workEmail: true,
      designation: true,
      hireDate: true,
      status: true,
      department: {
        select: { id: true, name: true },
      },
    },
  },
  template: {
    select: {
      id: true,
      name: true,
      version: true,
    },
  },
  tasks: {
    select: {
      id: true,
      status: true,
      dueAt: true,
      completedAt: true,
      notes: true,
      createdAt: true,
      updatedAt: true,
      templateTask: {
        select: {
          title: true,
          code: true,
          description: true,
          isRequired: true,
          displayOrder: true,
        },
      },
      assignedTo: {
        select: {
          id: true,
          email: true,
          employee: {
            select: { firstName: true, lastName: true },
          },
        },
      },
      completedBy: {
        select: {
          id: true,
          email: true,
          employee: {
            select: { firstName: true, lastName: true },
          },
        },
      },
    },
    orderBy: [{ templateTask: { displayOrder: "asc" } }, { createdAt: "asc" }],
  },
} satisfies Prisma.OnboardingSelect;

const onboardingTaskSelect = {
  id: true,
  onboardingId: true,
  status: true,
  dueAt: true,
  completedAt: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  templateTask: {
    select: {
      title: true,
      code: true,
      description: true,
      isRequired: true,
      displayOrder: true,
    },
  },
  assignedTo: {
    select: {
      id: true,
      email: true,
      employee: {
        select: { firstName: true, lastName: true },
      },
    },
  },
  completedBy: {
    select: {
      id: true,
      email: true,
      employee: {
        select: { firstName: true, lastName: true },
      },
    },
  },
} satisfies Prisma.OnboardingTaskSelect;

export type OnboardingServiceErrorCode =
  | "NOT_FOUND"
  | "INVALID_PAGINATION"
  | "CONCURRENT_UPDATE";

export class OnboardingServiceError extends Error {
  constructor(
    public readonly code: OnboardingServiceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "OnboardingServiceError";
  }
}

function mapTransactionError(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2034"
  ) {
    throw new OnboardingServiceError(
      "CONCURRENT_UPDATE",
      "Onboarding changed concurrently; retry the request",
    );
  }
  throw error;
}

export async function getOnboarding(query: ListOnboardingQuery) {
  const skip = (query.page - 1) * query.limit;
  if (!Number.isSafeInteger(skip)) {
    throw new OnboardingServiceError("INVALID_PAGINATION", "The requested page is too large");
  }

  const searchTerms = query.search ? query.search.split(/\s+/).filter(Boolean) : [];
  const where: Prisma.OnboardingWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          employee: {
            OR: [
              { employeeNumber: { contains: query.search, mode: "insensitive" } },
              {
                AND: searchTerms.map((term) => ({
                  OR: [
                    { firstName: { contains: term, mode: "insensitive" } },
                    { lastName: { contains: term, mode: "insensitive" } },
                  ],
                })),
              },
            ],
          },
        }
      : {}),
  };

  const [records, total] = await prisma.$transaction([
    prisma.onboarding.findMany({
      where,
      select: onboardingListSelect,
      orderBy: [{ startedAt: "desc" }, { id: "asc" }],
      skip,
      take: query.limit,
    }),
    prisma.onboarding.count({ where }),
  ]);

  return {
    records,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function getOnboardingById(onboardingId: string) {
  const onboarding = await prisma.onboarding.findUnique({
    where: { id: onboardingId },
    select: onboardingDetailSelect,
  });
  if (!onboarding) {
    throw new OnboardingServiceError("NOT_FOUND", "Onboarding record not found");
  }
  return onboarding;
}

export async function getMyOnboarding(userId: string) {
  const employee = await prisma.employee.findUnique({
    where: { userId },
    select: {
      onboardings: {
        orderBy: [{ startedAt: "desc" }, { id: "desc" }],
        take: 1,
        select: onboardingDetailSelect,
      },
    },
  });
  if (!employee) {
    throw new OnboardingServiceError("NOT_FOUND", "Employee profile not found");
  }

  const onboarding = employee.onboardings[0];
  if (!onboarding) {
    throw new OnboardingServiceError(
      "NOT_FOUND",
      "No onboarding record found for this employee",
    );
  }
  return onboarding;
}

export async function updateOnboardingTask(
  taskId: string,
  input: UpdateOnboardingTaskInput,
  actorId: string,
) {
  try {
    return await prisma.$transaction(
      async (transaction) => {
        const existingTask = await transaction.onboardingTask.findUnique({
          where: { id: taskId },
          select: {
            id: true,
            onboardingId: true,
            status: true,
            completedAt: true,
            completedById: true,
          },
        });
        if (!existingTask) {
          throw new OnboardingServiceError("NOT_FOUND", "Onboarding task not found");
        }

        const status = input.status ?? existingTask.status;
        const completedById =
          status === ChecklistStatus.COMPLETED
            ? input.status === ChecklistStatus.COMPLETED
              ? actorId
              : existingTask.completedById
            : null;
        const completedAt =
          status === ChecklistStatus.COMPLETED
            ? existingTask.status === ChecklistStatus.COMPLETED && existingTask.completedAt
              ? existingTask.completedAt
              : new Date()
            : null;

        const updatedTask = await transaction.onboardingTask.update({
          where: { id: taskId },
          data: {
            ...(input.status !== undefined ? { status: input.status } : {}),
            ...(input.notes !== undefined ? { notes: input.notes } : {}),
            completedById,
            completedAt,
          },
          select: onboardingTaskSelect,
        });

        const requiredTasks = await transaction.onboardingTask.findMany({
          where: { onboardingId: existingTask.onboardingId },
          select: {
            status: true,
            templateTask: {
              select: { isRequired: true },
            },
          },
        });
        const allRequiredTasksComplete = requiredTasks.every(
          (task) =>
            !task.templateTask.isRequired ||
            task.status === ChecklistStatus.COMPLETED ||
            task.status === ChecklistStatus.WAIVED,
        );
        const onboardingStatus = allRequiredTasksComplete
          ? ChecklistStatus.COMPLETED
          : ChecklistStatus.IN_PROGRESS;

        const onboarding = await transaction.onboarding.findUniqueOrThrow({
          where: { id: existingTask.onboardingId },
          select: { status: true, completedAt: true },
        });
        const onboardingCompletedAt =
          onboardingStatus === ChecklistStatus.COMPLETED
            ? onboarding.status === ChecklistStatus.COMPLETED && onboarding.completedAt
              ? onboarding.completedAt
              : new Date()
            : null;

        await transaction.onboarding.update({
          where: { id: existingTask.onboardingId },
          data: {
            status: onboardingStatus,
            completedAt: onboardingCompletedAt,
          },
        });

        return updatedTask;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    mapTransactionError(error);
  }
}
