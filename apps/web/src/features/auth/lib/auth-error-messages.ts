import { AUTH_ERROR_CODES } from "@app/shared";

import { HTTP_STATUS } from "@/lib/api-errors";
import { SessionSupersededError } from "@/lib/auth-bridge";
import { ApiError } from "@/lib/http-client";

const AUTH_ERROR_KEY_LIST = [
  "errors.ageTooYoung",
  "errors.emailInvalid",
  "errors.emailNotVerified",
  "errors.emailRequired",
  "errors.emailTaken",
  "errors.invalidCredentials",
  "errors.invalidToken",
  "errors.nameInvalid",
  "errors.nameRequired",
  "errors.nameTooLong",
  "errors.nameTooShort",
  "errors.nicknameInvalid",
  "errors.nicknameTaken",
  "errors.nicknameTooLong",
  "errors.nicknameTooShort",
  "errors.passwordMismatch",
  "errors.passwordRequired",
  "errors.passwordTooLong",
  "errors.required",
  "errors.serviceUnavailable",
  "errors.termsRequired",
  "errors.tooManyAttempts",
  "errors.unknown",
] as const;

export type AuthErrorKey = (typeof AUTH_ERROR_KEY_LIST)[number];

const MESSAGE_KEY_BY_TEXT = {
  "Name may contain only letters, spaces, apostrophes and hyphens": "errors.nameInvalid",
  "Name must be at least 2 characters long": "errors.nameTooShort",
  "Name must be at most 50 characters long": "errors.nameTooLong",
  "Name must contain at least one letter": "errors.nameInvalid",
  "Nickname may contain only Latin letters, digits, underscore and dot": "errors.nicknameInvalid",
  "Nickname must be at least 3 characters long": "errors.nicknameTooShort",
  "Nickname must be at most 20 characters long": "errors.nicknameTooLong",
  "Nickname must not contain consecutive dots or underscores": "errors.nicknameInvalid",
  "Nickname must start and end with a letter or digit": "errors.nicknameInvalid",
  "Password must be at least 8 characters long": "errors.passwordRequired",
  "Password must be at most 128 characters long": "errors.passwordTooLong",
  "Password must contain at least one digit": "errors.passwordRequired",
  "Password must contain at least one lowercase letter": "errors.passwordRequired",
  "Password must contain at least one special character": "errors.passwordRequired",
  "Password must contain at least one uppercase letter": "errors.passwordRequired",
} as const satisfies Record<string, AuthErrorKey>;

const FALLBACK_KEY_BY_FIELD = {
  email: "errors.emailInvalid",
  name: "errors.nameRequired",
  nickname: "errors.nicknameInvalid",
  password: "errors.passwordRequired",
} as const satisfies Record<string, AuthErrorKey>;

const AUTH_ERROR_KEYS = new Set<string>(AUTH_ERROR_KEY_LIST);

export type ResolvedMessage = { key: AuthErrorKey; kind: "key" } | { kind: "raw"; text: string };

type ServerFieldError<Field extends string> = {
  field: Field;
  key: AuthErrorKey;
};

type ServerFormError<Field extends string> = {
  fieldErrors: ServerFieldError<Field>[];
  formMessageKey: AuthErrorKey | null;
};

type ServerRejection<Field extends string> = {
  error: unknown;
  fields: Record<Field, AuthErrorKey>;
};

export function isEmailNotVerified(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === HTTP_STATUS.forbidden &&
    error.code === AUTH_ERROR_CODES.emailNotVerified
  );
}

export function isInvalidToken(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === HTTP_STATUS.badRequest &&
    error.fieldErrors === undefined
  );
}

export function resolveFieldMessage(field: string, message: string | undefined): ResolvedMessage {
  if (message === undefined || message === "") return { kind: "raw", text: "" };

  const direct = asAuthErrorKey(message);
  if (direct !== null) return { key: direct, kind: "key" };

  const byText = MESSAGE_KEY_BY_TEXT[message as keyof typeof MESSAGE_KEY_BY_TEXT];
  if (byText !== undefined) return { key: byText, kind: "key" };

  const byField = FALLBACK_KEY_BY_FIELD[field as keyof typeof FALLBACK_KEY_BY_FIELD];
  if (byField !== undefined) return { key: byField, kind: "key" };

  return { kind: "raw", text: message };
}

export function resolveServerError<Field extends string>({
  error,
  fields,
}: ServerRejection<Field>): ServerFormError<Field> {
  if (error instanceof SessionSupersededError) return { fieldErrors: [], formMessageKey: null };

  if (!(error instanceof ApiError)) {
    return { fieldErrors: [], formMessageKey: "errors.serviceUnavailable" };
  }

  const rejectedFields = error.fieldErrors ?? [];
  if (rejectedFields.length === 0) {
    return { fieldErrors: [], formMessageKey: mapFormMessageKey(error) };
  }

  const isMapped = (field: string): field is Field => Object.hasOwn(fields, field);
  const fieldErrors = rejectedFields
    .map(({ field }) => field)
    .filter(isMapped)
    .map((field) => ({ field, key: fields[field] }));
  const isFullyMapped = fieldErrors.length === rejectedFields.length;
  return { fieldErrors, formMessageKey: isFullyMapped ? null : "errors.unknown" };
}

function asAuthErrorKey(value: string): AuthErrorKey | null {
  return AUTH_ERROR_KEYS.has(value) ? (value as AuthErrorKey) : null;
}

function mapFormMessageKey(error: ApiError): AuthErrorKey {
  if (error.status === HTTP_STATUS.unauthorized) return "errors.invalidCredentials";
  if (error.status === HTTP_STATUS.forbidden && error.code === AUTH_ERROR_CODES.emailNotVerified) {
    return "errors.emailNotVerified";
  }
  if (error.status === HTTP_STATUS.tooManyRequests) return "errors.tooManyAttempts";
  if (error.status === HTTP_STATUS.badRequest) return "errors.unknown";
  return "errors.serviceUnavailable";
}
