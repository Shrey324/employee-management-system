import { Role } from "@prisma/client";
import { Router } from "express";
import {
  createAttendance,
  getAttendance,
  getAttendanceById,
  getMyAttendance,
  updateAttendance,
} from "../controllers/attendance.controller";
import { authenticate, requireRoles } from "../middleware/auth.middleware";

export const attendanceRouter = Router();

attendanceRouter.post(
  "/",
  authenticate,
  requireRoles(Role.ADMIN, Role.HR),
  createAttendance,
);
attendanceRouter.get("/", authenticate, requireRoles(Role.ADMIN, Role.HR), getAttendance);
attendanceRouter.get(
  "/me",
  authenticate,
  requireRoles(Role.ADMIN, Role.HR, Role.EMPLOYEE),
  getMyAttendance,
);
attendanceRouter.get(
  "/:id",
  authenticate,
  requireRoles(Role.ADMIN, Role.HR),
  getAttendanceById,
);
attendanceRouter.patch(
  "/:id",
  authenticate,
  requireRoles(Role.ADMIN, Role.HR),
  updateAttendance,
);
