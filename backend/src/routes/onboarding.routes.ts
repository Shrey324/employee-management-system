import { Role } from "@prisma/client";
import { Router } from "express";
import {
  getOnboarding,
  getOnboardingById,
  getMyOnboarding,
  updateOnboardingTask,
} from "../controllers/onboarding.controller";
import { authenticate, requireRoles } from "../middleware/auth.middleware";

export const onboardingRouter = Router();

onboardingRouter.get(
  "/me",
  authenticate,
  requireRoles(Role.EMPLOYEE),
  getMyOnboarding,
);

onboardingRouter.use(authenticate, requireRoles(Role.ADMIN, Role.HR));

onboardingRouter.get("/", getOnboarding);
onboardingRouter.get("/:id", getOnboardingById);
onboardingRouter.patch("/tasks/:taskId", updateOnboardingTask);
