import { Role } from "@prisma/client";
import { Router } from "express";
import {
  createEmployee,
  getEmployeeById,
  getEmployeeDesignations,
  getEmployees,
  getMyEmployeeProfile,
  updateEmployee,
  updateMyEmployeeProfile,
  updateEmployeeStatus,
} from "../controllers/employee.controller";
import { authenticate, requireRoles } from "../middleware/auth.middleware";

export const employeeRouter = Router();

employeeRouter.get("/", authenticate, requireRoles(Role.ADMIN, Role.HR), getEmployees);
employeeRouter.get(
  "/designations",
  authenticate,
  requireRoles(Role.ADMIN, Role.HR),
  getEmployeeDesignations,
);
employeeRouter.get(
  "/me",
  authenticate,
  requireRoles(Role.ADMIN, Role.HR, Role.EMPLOYEE),
  getMyEmployeeProfile,
);
employeeRouter.patch(
  "/me",
  authenticate,
  requireRoles(Role.ADMIN, Role.HR, Role.EMPLOYEE),
  updateMyEmployeeProfile,
);
employeeRouter.get("/:id", authenticate, requireRoles(Role.ADMIN, Role.HR), getEmployeeById);
employeeRouter.post("/", authenticate, requireRoles(Role.ADMIN, Role.HR), createEmployee);
employeeRouter.patch("/:id", authenticate, requireRoles(Role.ADMIN, Role.HR), updateEmployee);
employeeRouter.patch(
  "/:id/status",
  authenticate,
  requireRoles(Role.ADMIN, Role.HR),
  updateEmployeeStatus,
);
