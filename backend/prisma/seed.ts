import "dotenv/config";
import {
  AccountStatus,
  AttendanceStatus,
  ChecklistStatus,
  EmployeeStatus,
  PrismaClient,
  Role,
  Weekday,
} from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const passwordCost = 12;

type SeedAccount = {
  email: string;
  passwordHash: string;
  role: Role;
  employeeNumber: string;
  workEmail: string;
  firstName: string;
  lastName: string;
  designation: string;
  departmentCode: string;
  managerEmployeeNumber?: string;
  employeeStatus?: EmployeeStatus;
  includeAttendanceHistory?: boolean;
};

function requiredSeedPassword(name: string): string {
  const password = process.env[name];
  if (!password || password.length < 12) {
    throw new Error(`${name} must be set to a password with at least 12 characters`);
  }
  return password;
}

function getPreviousMonthWeekdays(): Date[] {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
  const dates: Date[] = [];

  for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
    const weekday = date.getUTCDay();
    if (weekday >= 1 && weekday <= 5) {
      dates.push(new Date(date));
    }
  }

  return dates;
}

function utcTimeOnDate(date: Date, hour: number, minute: number): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour, minute),
  );
}

function attendanceFor(employeeIndex: number, workDate: Date) {
  const dayOfMonth = workDate.getUTCDate();

  if ((dayOfMonth + employeeIndex) % 17 === 0) {
    return {
      checkIn: null,
      checkOut: null,
      workedMinutes: null,
      isLate: false,
      status: AttendanceStatus.ABSENT,
    };
  }

  if ((dayOfMonth + employeeIndex * 2) % 13 === 0) {
    return {
      checkIn: utcTimeOnDate(workDate, 9, 0),
      checkOut: utcTimeOnDate(workDate, 13, 0),
      workedMinutes: 240,
      isLate: false,
      status: AttendanceStatus.HALF_DAY,
    };
  }

  const isLate = (dayOfMonth + employeeIndex) % 7 === 0;
  return {
    checkIn: utcTimeOnDate(workDate, 9, isLate ? 20 : 0),
    checkOut: utcTimeOnDate(workDate, 17, isLate ? 20 : 0),
    workedMinutes: 480,
    isLate,
    status: AttendanceStatus.PRESENT,
  };
}

async function seed() {
  const existingUser = await prisma.user.findFirst({
    select: { id: true },
  });
  if (existingUser) {
    console.log("Database is already initialized; skipping seed data.");
    return;
  }

  if (
    process.env.NODE_ENV === "production" &&
    process.env.SEED_ON_EMPTY_DATABASE !== "true"
  ) {
    throw new Error(
      "Refusing to seed an empty production database unless SEED_ON_EMPTY_DATABASE=true",
    );
  }

  const adminPassword = requiredSeedPassword("SEED_ADMIN_PASSWORD");
  const hrPassword = requiredSeedPassword("SEED_HR_PASSWORD");
  const employeePassword = requiredSeedPassword("SEED_EMPLOYEE_PASSWORD");

  const [adminPasswordHash, hrPasswordHash, employeePasswordHash] = await Promise.all([
    bcrypt.hash(adminPassword, passwordCost),
    bcrypt.hash(hrPassword, passwordCost),
    bcrypt.hash(employeePassword, passwordCost),
  ]);

  const departments = await Promise.all([
    prisma.department.upsert({
      where: { code: "OPS" },
      create: {
        code: "OPS",
        name: "Operations",
        description: "Operations and people administration",
      },
      update: { name: "Operations", isActive: true },
    }),
    prisma.department.upsert({
      where: { code: "ENG" },
      create: {
        code: "ENG",
        name: "Engineering",
        description: "Product engineering team",
      },
      update: { name: "Engineering", isActive: true },
    }),
    prisma.department.upsert({
      where: { code: "HR" },
      create: {
        code: "HR",
        name: "Human Resources",
        description: "Human resources and employee support",
      },
      update: { name: "Human Resources", isActive: true },
    }),
  ]);
  const departmentIdByCode = new Map(departments.map((department) => [department.code, department.id]));

  const accounts: SeedAccount[] = [
    {
      email: "admin@ems.example",
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
      employeeNumber: "ADM-001",
      workEmail: "admin@ems.example",
      firstName: "Alex",
      lastName: "Admin",
      designation: "System Administrator",
      departmentCode: "OPS",
    },
    {
      email: "hr@ems.example",
      passwordHash: hrPasswordHash,
      role: Role.HR,
      employeeNumber: "HR-001",
      workEmail: "hr@ems.example",
      firstName: "Harper",
      lastName: "HR",
      designation: "HR Manager",
      departmentCode: "OPS",
    },
    {
      email: "employee1@ems.example",
      passwordHash: employeePasswordHash,
      role: Role.EMPLOYEE,
      employeeNumber: "EMP-001",
      workEmail: "employee1@ems.example",
      firstName: "Avery",
      lastName: "Morgan",
      designation: "Engineering Team Lead",
      departmentCode: "ENG",
    },
    {
      email: "employee2@ems.example",
      passwordHash: employeePasswordHash,
      role: Role.EMPLOYEE,
      employeeNumber: "EMP-002",
      workEmail: "employee2@ems.example",
      firstName: "Blake",
      lastName: "Patel",
      designation: "Software Engineer",
      departmentCode: "ENG",
      managerEmployeeNumber: "EMP-001",
    },
    {
      email: "employee3@ems.example",
      passwordHash: employeePasswordHash,
      role: Role.EMPLOYEE,
      employeeNumber: "EMP-003",
      workEmail: "employee3@ems.example",
      firstName: "Casey",
      lastName: "Kim",
      designation: "Software Engineer",
      departmentCode: "ENG",
      managerEmployeeNumber: "EMP-001",
    },
    {
      email: "employee4@ems.example",
      passwordHash: employeePasswordHash,
      role: Role.EMPLOYEE,
      employeeNumber: "EMP-004",
      workEmail: "employee4@ems.example",
      firstName: "Drew",
      lastName: "Singh",
      designation: "Operations Specialist",
      departmentCode: "OPS",
      managerEmployeeNumber: "HR-001",
    },
    {
      email: "employee5@ems.example",
      passwordHash: employeePasswordHash,
      role: Role.EMPLOYEE,
      employeeNumber: "EMP-005",
      workEmail: "employee5@ems.example",
      firstName: "Emery",
      lastName: "Garcia",
      designation: "Operations Specialist",
      departmentCode: "OPS",
      managerEmployeeNumber: "HR-001",
    },
    {
      email: "employee6@ems.example",
      passwordHash: employeePasswordHash,
      role: Role.EMPLOYEE,
      employeeNumber: "EMP-006",
      workEmail: "employee6@ems.example",
      firstName: "Finley",
      lastName: "Johnson",
      designation: "Operations Specialist",
      departmentCode: "OPS",
      managerEmployeeNumber: "HR-001",
      employeeStatus: EmployeeStatus.ONBOARDING,
      includeAttendanceHistory: false,
    },
  ];

  const employeeIdByNumber = new Map<string, string>();
  const employeeAccounts: SeedAccount[] = [];

  for (const account of accounts) {
    const user = await prisma.user.upsert({
      where: { email: account.email },
      create: {
        email: account.email,
        passwordHash: account.passwordHash,
        role: account.role,
        status: AccountStatus.ACTIVE,
      },
      update: {
        passwordHash: account.passwordHash,
        role: account.role,
        status: AccountStatus.ACTIVE,
      },
    });

    const departmentId = departmentIdByCode.get(account.departmentCode);
    if (!departmentId) {
      throw new Error(`Missing seeded department: ${account.departmentCode}`);
    }

    const managerId = account.managerEmployeeNumber
      ? employeeIdByNumber.get(account.managerEmployeeNumber)
      : null;
    if (account.managerEmployeeNumber && !managerId) {
      throw new Error(`Manager must be seeded first: ${account.managerEmployeeNumber}`);
    }

    const hireDate = new Date(Date.UTC(2024, 0, 15));
    const employee = await prisma.employee.upsert({
      where: { employeeNumber: account.employeeNumber },
      create: {
        employeeNumber: account.employeeNumber,
        userId: user.id,
        departmentId,
        managerId,
        workEmail: account.workEmail,
        firstName: account.firstName,
        lastName: account.lastName,
        designation: account.designation,
        hireDate,
        status: account.employeeStatus ?? EmployeeStatus.ACTIVE,
      },
      update: {
        userId: user.id,
        departmentId,
        managerId,
        workEmail: account.workEmail,
        firstName: account.firstName,
        lastName: account.lastName,
        designation: account.designation,
        hireDate,
        status: account.employeeStatus ?? EmployeeStatus.ACTIVE,
      },
    });

    employeeIdByNumber.set(account.employeeNumber, employee.id);
    if (account.role === Role.EMPLOYEE && account.includeAttendanceHistory !== false) {
      employeeAccounts.push(account);
    }
  }

  const policy = await prisma.attendancePolicy.upsert({
    where: { name_version: { name: "Standard Work Week", version: 1 } },
    create: {
      name: "Standard Work Week",
      version: 1,
      workdayStart: new Date("1970-01-01T09:00:00.000Z"),
      lateGraceMinutes: 15,
      halfDayMinimumMinutes: 240,
      fullDayMinimumMinutes: 480,
      timeZone: "UTC",
      effectiveFrom: new Date("2024-01-01T00:00:00.000Z"),
    },
    update: {},
  });

  const weekdays = [
    Weekday.MONDAY,
    Weekday.TUESDAY,
    Weekday.WEDNESDAY,
    Weekday.THURSDAY,
    Weekday.FRIDAY,
  ];
  await prisma.attendancePolicyWorkingDay.createMany({
    data: weekdays.map((weekday) => ({ policyId: policy.id, weekday })),
    skipDuplicates: true,
  });

  const workDates = getPreviousMonthWeekdays();
  for (let employeeIndex = 0; employeeIndex < employeeAccounts.length; employeeIndex += 1) {
    const account = employeeAccounts[employeeIndex];
    if (!account) {
      continue;
    }

    const employeeId = employeeIdByNumber.get(account.employeeNumber);
    if (!employeeId) {
      throw new Error(`Missing seeded employee: ${account.employeeNumber}`);
    }

    for (const workDate of workDates) {
      const attendance = attendanceFor(employeeIndex, workDate);
      await prisma.attendance.upsert({
        where: {
          employeeId_workDate: { employeeId, workDate },
        },
        create: {
          employeeId,
          policyId: policy.id,
          workDate,
          ...attendance,
        },
        update: {},
      });
    }
  }

  const onboardingTemplate = await prisma.onboardingTemplate.upsert({
    where: { name_version: { name: "Default Onboarding", version: 1 } },
    create: { name: "Default Onboarding", version: 1, isActive: true },
    update: { isActive: true },
  });

  const onboardingTasks = [
    ["DOCUMENTS", "Submit required documents", "Collect and review required employee documents."],
    ["LAPTOP", "Issue laptop", "Provide and record the employee laptop."],
    ["EMAIL", "Create work email", "Create and verify the employee work email account."],
    ["POLICIES", "Acknowledge company policies", "Record acknowledgement of company policies."],
    ["MANAGER_INTRO", "Meet the manager", "Schedule an introduction with the employee's manager."],
  ] as const;
  for (let index = 0; index < onboardingTasks.length; index += 1) {
    const [code, title, description] = onboardingTasks[index];
    if (!code || !title || !description) {
      continue;
    }

    await prisma.onboardingTaskTemplate.upsert({
      where: { templateId_code: { templateId: onboardingTemplate.id, code } },
      create: {
        templateId: onboardingTemplate.id,
        code,
        title,
        description,
        isRequired: true,
        displayOrder: index + 1,
      },
      update: { title, description, isRequired: true, displayOrder: index + 1 },
    });
  }

  const onboardingEmployeeId = employeeIdByNumber.get("EMP-006");
  if (!onboardingEmployeeId) {
    throw new Error("Missing seeded employee: EMP-006");
  }

  const existingOnboarding = await prisma.onboarding.findFirst({
    where: {
      employeeId: onboardingEmployeeId,
      templateId: onboardingTemplate.id,
    },
    orderBy: { createdAt: "asc" },
  });
  const onboarding =
    existingOnboarding ??
    (await prisma.onboarding.create({
      data: {
        employeeId: onboardingEmployeeId,
        templateId: onboardingTemplate.id,
      },
    }));

  const onboardingTaskTemplates = await prisma.onboardingTaskTemplate.findMany({
    where: { templateId: onboardingTemplate.id },
    orderBy: [{ displayOrder: "asc" }, { code: "asc" }],
  });
  for (const templateTask of onboardingTaskTemplates) {
    await prisma.onboardingTask.upsert({
      where: {
        onboardingId_templateTaskId: {
          onboardingId: onboarding.id,
          templateTaskId: templateTask.id,
        },
      },
      create: {
        onboardingId: onboarding.id,
        templateTaskId: templateTask.id,
        status: ChecklistStatus.PENDING,
      },
      update: {},
    });
  }

  const exitTemplate = await prisma.exitTemplate.upsert({
    where: { name_version: { name: "Default Exit", version: 1 } },
    create: { name: "Default Exit", version: 1, isActive: true },
    update: { isActive: true },
  });

  const exitTasks = [
    ["ASSET_RETURN", "Return company assets", "Collect and record company equipment and assets."],
    ["ACCESS_REVOCATION", "Revoke system access", "Revoke access to company systems on the approved date."],
    ["KNOWLEDGE_TRANSFER", "Complete knowledge transfer", "Document handover and transfer outstanding work."],
    ["FINAL_SETTLEMENT", "Complete final settlement", "Prepare and record final payroll and settlement."],
  ] as const;
  for (let index = 0; index < exitTasks.length; index += 1) {
    const [code, title, description] = exitTasks[index];
    if (!code || !title || !description) {
      continue;
    }

    await prisma.exitTaskTemplate.upsert({
      where: { templateId_code: { templateId: exitTemplate.id, code } },
      create: {
        templateId: exitTemplate.id,
        code,
        title,
        description,
        isRequired: true,
        displayOrder: index + 1,
      },
      update: { title, description, isRequired: true, displayOrder: index + 1 },
    });
  }

  console.log(
    `Seeded ${accounts.length} users, ${departments.length} departments, ` +
      `${employeeAccounts.length} employee attendance histories, and default checklist templates.`,
  );
}

seed()
  .catch((error: unknown) => {
    console.error("Database seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
