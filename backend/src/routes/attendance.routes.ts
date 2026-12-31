import { Role } from "@prisma/client";
import { Router } from "express";
import {
  createAttendance,
  checkIn,
  checkOut,
  getAttendance,
  getAttendanceById,
  getMyAttendance,
  updateAttendance,
} from "../controllers/attendance.controller";
import { authenticate, requireRoles } from "../middleware/auth.middleware";

export const attendanceRouter = Router();

attendanceRouter.post(
  "/check-in",
  authenticate,
  requireRoles(Role.EMPLOYEE, Role.HR),
  checkIn,
);
attendanceRouter.post(
  "/check-out",
  authenticate,
  requireRoles(Role.EMPLOYEE, Role.HR),
  checkOut,
);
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
