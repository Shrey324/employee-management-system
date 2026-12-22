import {
  AttendanceStatus,
  ChecklistStatus,
  EmployeeStatus,
  Role,
} from "@prisma/client";
import { prisma } from "../lib/prisma";

const kolkataTimeZone = "Asia/Kolkata";

interface KolkataDateParts {
  year: number;
  month: number;
  day: number;
}

interface DashboardDateRange {
  today: Date;
  monthStart: Date;
  nextMonthStart: Date;
}

export type DashboardServiceErrorCode = "EMPLOYEE_PROFILE_NOT_FOUND";

export class DashboardServiceError extends Error {
  constructor(
    public readonly code: DashboardServiceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DashboardServiceError";
  }
}

function getKolkataDateParts(timestamp: Date): KolkataDateParts {
  const dateParts = new Intl.DateTimeFormat("en-US", {
    timeZone: kolkataTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(timestamp);
  const year = Number(dateParts.find((part) => part.type === "year")?.value);
  const month = Number(dateParts.find((part) => part.type === "month")?.value);
  const day = Number(dateParts.find((part) => part.type === "day")?.value);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    throw new Error("Unable to determine the calendar date in Asia/Kolkata");
  }

  return { year, month, day };
}

function getDashboardDateRange(timestamp: Date): DashboardDateRange {
  const { year, month, day } = getKolkataDateParts(timestamp);
  return {
    today: new Date(Date.UTC(year, month - 1, day)),
    monthStart: new Date(Date.UTC(year, month - 1, 1)),
    nextMonthStart: new Date(Date.UTC(year, month, 1)),
  };
}

async function getManagementDashboardSummary(today: Date) {
  const [
    totalEmployees,
    activeEmployees,
    presentToday,
    absentToday,
    onboardingInProgress,
    openExits,
    statusGroups,
    departments,
  ] = await prisma.$transaction([
    prisma.employee.count(),
    prisma.employee.count({ where: { status: EmployeeStatus.ACTIVE } }),
    prisma.attendance.count({
      where: { workDate: today, status: AttendanceStatus.PRESENT },
    }),
    prisma.attendance.count({
      where: { workDate: today, status: AttendanceStatus.ABSENT },
    }),
    prisma.onboarding.count({ where: { status: ChecklistStatus.IN_PROGRESS } }),
    prisma.employee.count({ where: { status: EmployeeStatus.NOTICE_PERIOD } }),
    prisma.employee.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.department.findMany({
      select: {
        name: true,
        _count: {
          select: { employees: true },
        },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const countByStatus = new Map(
    statusGroups.map((group) => [group.status, group._count._all]),
  );
  const employeeCountByStatus = [
    EmployeeStatus.ONBOARDING,
    EmployeeStatus.ACTIVE,
    EmployeeStatus.NOTICE_PERIOD,
    EmployeeStatus.EXITED,
  ].map((status) => ({
    status,
    count: countByStatus.get(status) ?? 0,
  }));

  const employeeCountByDepartment = departments.map((department) => ({
    departmentName: department.name,
    employeeCount: department._count.employees,
  }));

  return {
    totalEmployees,
    activeEmployees,
    presentToday,
    absentToday,
    onboardingInProgress,
    openExits,
    employeeCountByStatus,
    employeeCountByDepartment,
  };
}

async function getAdminDashboardSummary(today: Date) {
  return getManagementDashboardSummary(today);
}

async function getHrDashboardSummary(today: Date) {
  const summary = await getManagementDashboardSummary(today);

  return {
    presentToday: summary.presentToday,
    absentToday: summary.absentToday,
    pendingOnboarding: summary.onboardingInProgress,
    onboardingInProgress: summary.onboardingInProgress,
    openExits: summary.openExits,
    employeeCountByStatus: summary.employeeCountByStatus,
    employeeCountByDepartment: summary.employeeCountByDepartment,
  };
}

async function getEmployeeDashboardSummary(
  userId: string,
  dateRange: DashboardDateRange,
) {
  const employee = await prisma.employee.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (!employee) {
    throw new DashboardServiceError(
      "EMPLOYEE_PROFILE_NOT_FOUND",
      "Employee profile not found",
    );
  }

  const monthAttendanceWhere = {
    employeeId: employee.id,
    workDate: {
      gte: dateRange.monthStart,
      lt: dateRange.nextMonthStart,
    },
  };

  const [presentCount, halfDayCount, workedMinutes, onboarding] =
    await prisma.$transaction([
      prisma.attendance.count({
        where: {
          ...monthAttendanceWhere,
          status: AttendanceStatus.PRESENT,
        },
      }),
      prisma.attendance.count({
        where: {
          ...monthAttendanceWhere,
          status: AttendanceStatus.HALF_DAY,
        },
      }),
      prisma.attendance.aggregate({
        where: monthAttendanceWhere,
        _sum: { workedMinutes: true },
      }),
      prisma.onboarding.findFirst({
        where: { employeeId: employee.id },
        orderBy: [{ startedAt: "desc" }, { id: "desc" }],
        select: { id: true },
      }),
    ]);

  let totalRequiredTasks = 0;
  let completedRequiredTasks = 0;

  if (onboarding) {
    [totalRequiredTasks, completedRequiredTasks] = await prisma.$transaction([
      prisma.onboardingTask.count({
        where: {
          onboardingId: onboarding.id,
          templateTask: { isRequired: true },
        },
      }),
      prisma.onboardingTask.count({
        where: {
          onboardingId: onboarding.id,
          templateTask: { isRequired: true },
          status: { in: [ChecklistStatus.COMPLETED, ChecklistStatus.WAIVED] },
        },
      }),
    ]);
  }

  const onboardingProgressPercentage = onboarding
    ? totalRequiredTasks === 0
      ? 100
      : Math.round((completedRequiredTasks / totalRequiredTasks) * 100)
    : 0;

  return {
    presentDays: presentCount + halfDayCount / 2,
    workedHours: (workedMinutes._sum.workedMinutes ?? 0) / 60,
    onboardingProgress: {
      completedRequiredTasks,
      totalRequiredTasks,
      percentage: onboardingProgressPercentage,
    },
  };
}

export async function getDashboardSummary(userId: string, role: Role) {
  const dateRange = getDashboardDateRange(new Date());

  switch (role) {
    case Role.ADMIN:
      return getAdminDashboardSummary(dateRange.today);
    case Role.HR:
      return getHrDashboardSummary(dateRange.today);
    case Role.EMPLOYEE:
      return getEmployeeDashboardSummary(userId, dateRange);
    default:
      throw new Error(`Unsupported dashboard role: ${role}`);
  }
}
