import { Role } from "@prisma/client";
import { Router } from "express";
import {
  getOnboarding,
  getOnboardingById,
  getOnboardingDocuments,
  getMyOnboarding,
  getMyOnboardingDocuments,
  downloadOnboardingDocument,
  reviewOnboardingDocument,
  uploadMyOnboardingDocument,
  updateOnboardingTask,
} from "../controllers/onboarding.controller";
import { authenticate, requireRoles } from "../middleware/auth.middleware";
import { receiveOnboardingDocument } from "../middleware/onboarding-document-upload.middleware";

export const onboardingRouter = Router();

onboardingRouter.get(
  "/me",
  authenticate,
  requireRoles(Role.EMPLOYEE, Role.HR),
  getMyOnboarding,
);
onboardingRouter.get(
  "/me/documents",
  authenticate,
  requireRoles(Role.EMPLOYEE, Role.HR),
  getMyOnboardingDocuments,
);
onboardingRouter.post(
  "/me/documents",
  authenticate,
  requireRoles(Role.EMPLOYEE, Role.HR),
  receiveOnboardingDocument,
  uploadMyOnboardingDocument,
);

onboardingRouter.use(authenticate, requireRoles(Role.ADMIN, Role.HR));

onboardingRouter.get(
  "/documents/:documentId/download",
  downloadOnboardingDocument,
);
onboardingRouter.patch(
  "/documents/:documentId/review",
  reviewOnboardingDocument,
);
onboardingRouter.get("/:id/documents", getOnboardingDocuments);
onboardingRouter.get("/", getOnboarding);
onboardingRouter.get("/:id", getOnboardingById);
onboardingRouter.patch("/tasks/:taskId", updateOnboardingTask);
