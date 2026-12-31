import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import { prisma } from "./lib/prisma";
import { attendanceRouter } from "./routes/attendance.routes";
import { authRouter } from "./routes/auth.routes";
import { dashboardRouter } from "./routes/dashboard.routes";
import { departmentRouter } from "./routes/department.routes";
import { employeeRouter } from "./routes/employee.routes";
import { onboardingRouter } from "./routes/onboarding.routes";

const allowedOrigins = new Set([
  "http://localhost:5173",
  "http://localhost:8080",
]);
if (process.env.FRONTEND_URL) {
  allowedOrigins.add(process.env.FRONTEND_URL);
}

export const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(cors({ origin: [...allowedOrigins] }));
app.use(express.json({ limit: "1mb" }));
app.use("/api/auth", authRouter);
app.use("/api/attendance", attendanceRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/departments", departmentRouter);
app.use("/api/employees", employeeRouter);
app.use("/api/onboarding", onboardingRouter);

app.get("/api/health/live", (_request: Request, response: Response) => {
  response.status(200).json({ status: "ok" });
});

app.get("/api/health", async (_request: Request, response: Response, next: NextFunction) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    response.status(200).json({ status: "ok", database: "connected" });
  } catch (error) {
    next(error);
  }
});

app.use((_request: Request, response: Response) => {
  response.status(404).json({ error: "Route not found" });
});

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  if (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.parse.failed"
  ) {
    response.status(400).json({ error: "Invalid JSON request body" });
    return;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.too.large"
  ) {
    response.status(413).json({ error: "Request body too large" });
    return;
  }

  console.error(error);
  response.status(500).json({
    error: "Internal server error",
  });
});
