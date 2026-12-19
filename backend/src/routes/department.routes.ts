import { Role } from "@prisma/client";
import { Router } from "express";
import {
  createDepartment,
  deleteDepartment,
  getDepartmentById,
  getDepartments,
  updateDepartment,
} from "../controllers/department.controller";
import { authenticate, requireRoles } from "../middleware/auth.middleware";

export const departmentRouter = Router();

departmentRouter.use(authenticate, requireRoles(Role.ADMIN, Role.HR));

departmentRouter.get("/", getDepartments);
departmentRouter.get("/:id", getDepartmentById);
departmentRouter.post("/", createDepartment);
departmentRouter.patch("/:id", updateDepartment);
departmentRouter.delete("/:id", deleteDepartment);
