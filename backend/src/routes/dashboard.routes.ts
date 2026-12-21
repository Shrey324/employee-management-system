import { Role } from "@prisma/client";
import { Router } from "express";
import { getDashboardSummary } from "../controllers/dashboard.controller";
import { authenticate, requireRoles } from "../middleware/auth.middleware";

export const dashboardRouter = Router();

dashboardRouter.get(
  "/summary",
  authenticate,
  requireRoles(Role.ADMIN, Role.HR, Role.EMPLOYEE),
  getDashboardSummary,
);
