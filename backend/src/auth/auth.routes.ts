import { Router } from "express";
import { requireUser } from "../middleware/request-user.middleware.js";
import { getProfile, login, logout, refresh, register, saveProfile } from "./auth.controller.js";
import { limitCredentialAttempts, protectAuthMutation } from "./auth.middleware.js";
import { parseAuthJson } from "./auth.validation.js";

const router = Router();

router.use((_request, response, next) => {
  response.set("Cache-Control", "no-store");
  next();
});

router.post("/sign-up", protectAuthMutation, limitCredentialAttempts, parseAuthJson, register);
router.post("/sign-in", protectAuthMutation, limitCredentialAttempts, parseAuthJson, login);
router.post("/refresh", protectAuthMutation, refresh);
router.post("/logout", protectAuthMutation, logout);
router.get("/me", requireUser, getProfile);
router.patch("/me", requireUser, parseAuthJson, saveProfile);

export default router;
