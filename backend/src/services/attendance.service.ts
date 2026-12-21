import { AttendanceStatus, Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import type {
  CreateAttendanceInput,
  ListAttendanceQuery,
  MyAttendanceQuery,
  UpdateAttendanceInput,
} from "../validation/attendance.validation";

const attendanceSelect = {
  id: true,
  employeeId: true,
  policyId: true,
  workDate: true,
  checkIn: true,
  checkOut: true,
  workedMinutes: true,
  isLate: true,
  status: true,
  note: true,
  createdAt: true,
  updatedAt: true,
  employee: {
    select: {
      employeeNumber: true,
      firstName: true,
      lastName: true,
      designation: true,
      department: {
        select: {
          name: true,
        },
      },
    },
  },
} satisfies Prisma.AttendanceSelect;

export type AttendanceRecord = Prisma.AttendanceGetPayload<{
  select: typeof attendanceSelect;
}>;

export type AttendanceServiceErrorCode =
  | "NOT_FOUND"
  | "EMPLOYEE_PROFILE_NOT_FOUND"
  | "INVALID_PAGINATION"
  | "EMPLOYEE_NOT_FOUND"
  | "ATTENDANCE_POLICY_NOT_FOUND"
  | "ATTENDANCE_POLICY_NOT_EFFECTIVE"
  | "DUPLICATE_ATTENDANCE"
  | "INVALID_ATTENDANCE_TIME"
  | "CHECK_IN_REQUIRED"
  | "ALREADY_CHECKED_OUT";

export class AttendanceServiceError extends Error {
  constructor(
    public readonly code: AttendanceServiceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AttendanceServiceError";
  }
}

interface AttendanceQuery {
  page: number;
  limit: number;
  workDate?: string | undefined;
  fromDate?: string | undefined;
  toDate?: string | undefined;
  employeeId?: string | undefined;
  status?: AttendanceStatus | undefined;
}

function toDatabaseDate(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

function getKolkataWorkDate(timestamp: Date): Date {
  const dateParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(timestamp);
  const year = dateParts.find((part) => part.type === "year")?.value;
  const month = dateParts.find((part) => part.type === "month")?.value;
  const day = dateParts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) {
    throw new Error("Unable to determine the work date in Asia/Kolkata");
  }

  return toDatabaseDate(`${year}-${month}-${day}`);
}

function getWorkedMinutes(checkIn: string, checkOut: string): number {
  return Math.floor((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 60_000);
}

async function findEmployeeIdForUser(
  userId: string,
  transaction: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<string> {
  const employee = await transaction.employee.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (!employee) {
    throw new AttendanceServiceError(
      "EMPLOYEE_PROFILE_NOT_FOUND",
      "Employee profile not found",
    );
  }
  return employee.id;
}

async function findAttendancePage(query: AttendanceQuery, employeeId?: string) {
  const skip = (query.page - 1) * query.limit;
  if (!Number.isSafeInteger(skip)) {
    throw new AttendanceServiceError("INVALID_PAGINATION", "The requested page is too large");
  }

  const workDate: Prisma.DateTimeFilter = {};
  if (query.workDate) {
    workDate.equals = toDatabaseDate(query.workDate);
  }
  if (query.fromDate) {
    workDate.gte = toDatabaseDate(query.fromDate);
  }
  if (query.toDate) {
    workDate.lte = toDatabaseDate(query.toDate);
  }

  const where: Prisma.AttendanceWhereInput = {
    ...(employeeId ? { employeeId } : query.employeeId ? { employeeId: query.employeeId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(Object.keys(workDate).length > 0 ? { workDate } : {}),
  };

  const [records, total] = await prisma.$transaction([
    prisma.attendance.findMany({
      where,
      select: attendanceSelect,
      orderBy: [{ workDate: "desc" }, { employeeId: "asc" }],
      skip,
      take: query.limit,
    }),
    prisma.attendance.count({ where }),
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

export async function checkInEmployee(userId: string): Promise<AttendanceRecord> {
  const checkedInAt = new Date();
  const workDate = getKolkataWorkDate(checkedInAt);

  try {
    const employeeId = await findEmployeeIdForUser(userId);
    return await prisma.attendance.create({
      data: {
        employeeId,
        workDate,
        checkIn: checkedInAt,
        status: AttendanceStatus.PRESENT,
      },
      select: attendanceSelect,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AttendanceServiceError(
        "DUPLICATE_ATTENDANCE",
        "You have already checked in for this work date",
      );
    }
    throw error;
  }
}

export async function checkOutEmployee(userId: string): Promise<AttendanceRecord> {
  const checkedOutAt = new Date();
  const workDate = getKolkataWorkDate(checkedOutAt);

  return prisma.$transaction(async (transaction) => {
    const employeeId = await findEmployeeIdForUser(userId, transaction);
    const attendance = await transaction.attendance.findUnique({
      where: {
        employeeId_workDate: {
          employeeId,
          workDate,
        },
      },
      select: {
        id: true,
        checkIn: true,
        checkOut: true,
      },
    });

    if (!attendance?.checkIn) {
      throw new AttendanceServiceError(
        "CHECK_IN_REQUIRED",
        "You must check in before checking out",
      );
    }
    if (attendance.checkOut) {
      throw new AttendanceServiceError(
        "ALREADY_CHECKED_OUT",
        "You have already checked out for this work date",
      );
    }
    if (checkedOutAt.getTime() <= attendance.checkIn.getTime()) {
      throw new AttendanceServiceError(
        "INVALID_ATTENDANCE_TIME",
        "Check-out must be later than check-in",
      );
    }

    const updateResult = await transaction.attendance.updateMany({
      where: {
        id: attendance.id,
        checkOut: null,
      },
      data: {
        checkOut: checkedOutAt,
        workedMinutes: getWorkedMinutes(
          attendance.checkIn.toISOString(),
          checkedOutAt.toISOString(),
        ),
      },
    });
    if (updateResult.count === 0) {
      throw new AttendanceServiceError(
        "ALREADY_CHECKED_OUT",
        "You have already checked out for this work date",
      );
    }

    const updatedAttendance = await transaction.attendance.findUnique({
      where: { id: attendance.id },
      select: attendanceSelect,
    });
    if (!updatedAttendance) {
      throw new AttendanceServiceError("NOT_FOUND", "Attendance record not found");
    }
    return updatedAttendance;
  });
}

export async function createAttendance(
  input: CreateAttendanceInput,
): Promise<AttendanceRecord> {
  if (input.checkOut && !input.checkIn) {
    throw new AttendanceServiceError(
      "INVALID_ATTENDANCE_TIME",
      "Check-in is required when check-out is provided",
    );
  }

  if (
    input.checkIn &&
    input.checkOut &&
    new Date(input.checkOut).getTime() <= new Date(input.checkIn).getTime()
  ) {
    throw new AttendanceServiceError(
      "INVALID_ATTENDANCE_TIME",
      "Check-out must be later than check-in",
    );
  }

  const workDate = toDatabaseDate(input.workDate);

  try {
    return await prisma.$transaction(async (transaction) => {
      const employee = await transaction.employee.findUnique({
        where: { id: input.employeeId },
        select: { id: true },
      });
      if (!employee) {
        throw new AttendanceServiceError("EMPLOYEE_NOT_FOUND", "Employee not found");
      }

      if (input.policyId) {
        const policy = await transaction.attendancePolicy.findUnique({
          where: { id: input.policyId },
          select: { id: true, effectiveFrom: true, effectiveUntil: true },
        });
        if (!policy) {
          throw new AttendanceServiceError(
            "ATTENDANCE_POLICY_NOT_FOUND",
            "Attendance policy not found",
          );
        }

        if (
          workDate < policy.effectiveFrom ||
          (policy.effectiveUntil !== null && workDate > policy.effectiveUntil)
        ) {
          throw new AttendanceServiceError(
            "ATTENDANCE_POLICY_NOT_EFFECTIVE",
            "Attendance policy is not effective on the work date",
          );
        }
      }

      const existingAttendance = await transaction.attendance.findUnique({
        where: {
          employeeId_workDate: {
            employeeId: input.employeeId,
            workDate,
          },
        },
        select: { id: true },
      });
      if (existingAttendance) {
        throw new AttendanceServiceError(
          "DUPLICATE_ATTENDANCE",
          "Attendance already exists for this employee and work date",
        );
      }

      return transaction.attendance.create({
        data: {
          employeeId: input.employeeId,
          workDate,
          status: input.status,
          workedMinutes:
            input.checkIn && input.checkOut
              ? getWorkedMinutes(input.checkIn, input.checkOut)
              : null,
          ...(input.checkIn ? { checkIn: new Date(input.checkIn) } : {}),
          ...(input.checkOut ? { checkOut: new Date(input.checkOut) } : {}),
          ...(input.policyId ? { policyId: input.policyId } : {}),
          ...(input.note !== undefined ? { note: input.note } : {}),
        },
        select: attendanceSelect,
      });
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AttendanceServiceError(
        "DUPLICATE_ATTENDANCE",
        "Attendance already exists for this employee and work date",
      );
    }

    throw error;
  }
}

export async function updateAttendance(
  attendanceId: string,
  input: UpdateAttendanceInput,
  actor: { id: string; email: string },
): Promise<AttendanceRecord> {
  return prisma.$transaction(async (transaction) => {
    const currentAttendance = await transaction.attendance.findUnique({
      where: { id: attendanceId },
      select: attendanceSelect,
    });
    if (!currentAttendance) {
      throw new AttendanceServiceError("NOT_FOUND", "Attendance record not found");
    }

    const checkIn =
      input.checkIn === undefined
        ? currentAttendance.checkIn
        : input.checkIn === null
          ? null
          : new Date(input.checkIn);
    const checkOut =
      input.checkOut === undefined
        ? currentAttendance.checkOut
        : input.checkOut === null
          ? null
          : new Date(input.checkOut);
    const status = input.status ?? currentAttendance.status;

    if (checkOut && !checkIn) {
      throw new AttendanceServiceError(
        "INVALID_ATTENDANCE_TIME",
        "Check-in is required when check-out is provided",
      );
    }

    if (checkIn && checkOut && checkOut.getTime() <= checkIn.getTime()) {
      throw new AttendanceServiceError(
        "INVALID_ATTENDANCE_TIME",
        "Check-out must be later than check-in",
      );
    }

    const workedMinutes =
      checkIn && checkOut
        ? Math.floor((checkOut.getTime() - checkIn.getTime()) / 60_000)
        : null;

    await transaction.attendanceCorrection.create({
      data: {
        attendanceId,
        correctedById: actor.id,
        correctedByEmail: actor.email,
        reason: input.reason,
        oldCheckIn: currentAttendance.checkIn,
        newCheckIn: checkIn,
        oldCheckOut: currentAttendance.checkOut,
        newCheckOut: checkOut,
        oldWorkedMinutes: currentAttendance.workedMinutes,
        newWorkedMinutes: workedMinutes,
        oldIsLate: currentAttendance.isLate,
        newIsLate: currentAttendance.isLate,
        oldStatus: currentAttendance.status,
        newStatus: status,
      },
    });

    return transaction.attendance.update({
      where: { id: attendanceId },
      data: {
        checkIn,
        checkOut,
        workedMinutes,
        status,
      },
      select: attendanceSelect,
    });
  });
}

export async function getAttendance(query: ListAttendanceQuery) {
  return findAttendancePage(query);
}

export async function getMyAttendance(userId: string, query: MyAttendanceQuery) {
  const employeeId = await findEmployeeIdForUser(userId);
  return findAttendancePage(query, employeeId);
}

export async function getAttendanceById(attendanceId: string): Promise<AttendanceRecord> {
  const attendance = await prisma.attendance.findUnique({
    where: { id: attendanceId },
    select: attendanceSelect,
  });
  if (!attendance) {
    throw new AttendanceServiceError("NOT_FOUND", "Attendance record not found");
  }
  return attendance;
}
