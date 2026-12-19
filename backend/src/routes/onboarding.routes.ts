import { Role } from "@prisma/client";
import { Router } from "express";
import {
  getOnboarding,
  getOnboardingById,
  updateOnboardingTask,
} from "../controllers/onboarding.controller";
import { authenticate, requireRoles } from "../middleware/auth.middleware";

export const onboardingRouter = Router();

onboardingRouter.use(authenticate, requireRoles(Role.ADMIN, Role.HR));

onboardingRouter.get("/", getOnboarding);
onboardingRouter.get("/:id", getOnboardingById);
onboardingRouter.patch("/tasks/:taskId", updateOnboardingTask);
