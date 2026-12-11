import { AppError } from "../errors/app.error.js";
import { isUuid } from "./uuid.validation.js";

export function validateUserId(value: unknown): string {
  if (!isUuid(value)) {
    throw new AppError(
      400,
      "Send exactly one userId query parameter containing a valid user UUID.",
      "invalid_user_id",
    );
  }
  return value;
}
