import { ChecklistStatus, DocumentReviewStatus, Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { mkdir, realpath, stat, unlink, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { prisma } from "../lib/prisma";
import type {
  ListOnboardingQuery,
  ReviewOnboardingDocumentInput,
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

const onboardingDocumentSelect = {
  id: true,
  fileName: true,
  mimeType: true,
  fileSizeBytes: true,
  reviewStatus: true,
  uploadedAt: true,
} satisfies Prisma.OnboardingDocumentSelect;

const onboardingDocumentMetadataSelect = {
  id: true,
  fileName: true,
  mimeType: true,
  fileSizeBytes: true,
  reviewStatus: true,
  uploadedAt: true,
  reviewedAt: true,
  reviewNote: true,
  reviewer: {
    select: {
      id: true,
      email: true,
      employee: {
        select: {
          firstName: true,
          lastName: true,
        },
      },
    },
  },
} satisfies Prisma.OnboardingDocumentSelect;

export type OnboardingServiceErrorCode =
  | "NOT_FOUND"
  | "INVALID_PAGINATION"
  | "CONCURRENT_UPDATE"
  | "UNSUPPORTED_DOCUMENT_TYPE"
  | "DOCUMENT_ALREADY_REVIEWED";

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

export async function createMyOnboardingDocument(
  userId: string,
  input: {
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    content: Buffer;
  },
) {
  const onboarding = await getMyOnboarding(userId);
  const extensionByMimeType: Record<string, string> = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
  };
  const extension = extensionByMimeType[input.mimeType];
  if (!extension) {
    throw new OnboardingServiceError(
      "UNSUPPORTED_DOCUMENT_TYPE",
      "Unsupported onboarding document type",
    );
  }

  const generatedFileName = `${randomUUID()}.${extension}`;
  const relativeStoragePath = `onboarding/${generatedFileName}`;
  const uploadDirectory = join(process.cwd(), "uploads", "onboarding");
  const absoluteStoragePath = join(uploadDirectory, generatedFileName);

  await mkdir(uploadDirectory, { recursive: true });
  await writeFile(absoluteStoragePath, input.content, { flag: "wx" });

  try {
    return await prisma.onboardingDocument.create({
      data: {
        employeeId: onboarding.employee.id,
        onboardingId: onboarding.id,
        fileName: input.fileName,
        storagePath: relativeStoragePath,
        mimeType: input.mimeType,
        fileSizeBytes: BigInt(input.fileSizeBytes),
      },
      select: onboardingDocumentSelect,
    });
  } catch (error) {
    try {
      await unlink(absoluteStoragePath);
    } catch (cleanupError) {
      const cleanupCode =
        typeof cleanupError === "object" &&
        cleanupError !== null &&
        "code" in cleanupError &&
        typeof cleanupError.code === "string"
          ? cleanupError.code
          : null;
      if (cleanupCode !== "ENOENT") {
        throw new AggregateError(
          [error, cleanupError],
          "Could not persist onboarding document and clean up the uploaded file",
        );
      }
    }
    throw error;
  }
}

function isPathInsideDirectory(directory: string, filePath: string): boolean {
  const relativePath = relative(directory, filePath);
  return (
    relativePath !== "" &&
    relativePath !== ".." &&
    !relativePath.startsWith(`..${sep}`) &&
    !isAbsolute(relativePath)
  );
}

function isMissingFileError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

function documentNotFound(): OnboardingServiceError {
  return new OnboardingServiceError("NOT_FOUND", "Onboarding document not found");
}

export async function getOnboardingDocuments(onboardingId: string) {
  const onboarding = await prisma.onboarding.findUnique({
    where: { id: onboardingId },
    select: { id: true },
  });
  if (!onboarding) {
    throw new OnboardingServiceError("NOT_FOUND", "Onboarding record not found");
  }

  return prisma.onboardingDocument.findMany({
    where: { onboardingId },
    select: onboardingDocumentMetadataSelect,
    orderBy: [{ uploadedAt: "desc" }, { id: "asc" }],
  });
}

export async function getMyOnboardingDocuments(userId: string) {
  const onboarding = await getMyOnboarding(userId);

  return prisma.onboardingDocument.findMany({
    where: { onboardingId: onboarding.id },
    select: onboardingDocumentMetadataSelect,
    orderBy: [{ uploadedAt: "desc" }, { id: "asc" }],
  });
}

export async function getOnboardingDocumentForDownload(
  documentId: string,
): Promise<{ filePath: string; fileName: string; mimeType: string }> {
  const document = await prisma.onboardingDocument.findUnique({
    where: { id: documentId },
    select: {
      fileName: true,
      storagePath: true,
      mimeType: true,
    },
  });
  if (!document) {
    throw documentNotFound();
  }

  const allowedMimeTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);
  if (!allowedMimeTypes.has(document.mimeType)) {
    throw documentNotFound();
  }

  const uploadsDirectory = resolve(process.cwd(), "uploads");
  const onboardingDirectory = resolve(uploadsDirectory, "onboarding");
  const resolvedFilePath = resolve(uploadsDirectory, document.storagePath);
  if (!isPathInsideDirectory(onboardingDirectory, resolvedFilePath)) {
    throw documentNotFound();
  }

  try {
    const [realOnboardingDirectory, realFilePath] = await Promise.all([
      realpath(onboardingDirectory),
      realpath(resolvedFilePath),
    ]);
    if (!isPathInsideDirectory(realOnboardingDirectory, realFilePath)) {
      throw documentNotFound();
    }

    const fileStats = await stat(realFilePath);
    if (!fileStats.isFile()) {
      throw documentNotFound();
    }

    return {
      filePath: realFilePath,
      fileName: document.fileName,
      mimeType: document.mimeType,
    };
  } catch (error) {
    if (error instanceof OnboardingServiceError) {
      throw error;
    }
    if (isMissingFileError(error)) {
      throw documentNotFound();
    }
    throw error;
  }
}

export async function reviewOnboardingDocument(
  documentId: string,
  reviewerId: string,
  input: ReviewOnboardingDocumentInput,
) {
  try {
    return await prisma.$transaction(
      async (transaction) => {
        const updateResult = await transaction.onboardingDocument.updateMany({
          where: {
            id: documentId,
            reviewStatus: DocumentReviewStatus.PENDING,
          },
          data: {
            reviewStatus: input.status,
            reviewerId,
            reviewedAt: new Date(),
            reviewNote: input.reviewNote ?? null,
          },
        });

        if (updateResult.count === 0) {
          const document = await transaction.onboardingDocument.findUnique({
            where: { id: documentId },
            select: { id: true },
          });
          if (!document) {
            throw documentNotFound();
          }
          throw new OnboardingServiceError(
            "DOCUMENT_ALREADY_REVIEWED",
            "Onboarding document has already been reviewed",
          );
        }

        const updatedDocument = await transaction.onboardingDocument.findUnique({
          where: { id: documentId },
          select: onboardingDocumentMetadataSelect,
        });
        if (!updatedDocument) {
          throw documentNotFound();
        }
        return updatedDocument;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    mapTransactionError(error);
  }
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
