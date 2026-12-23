import type { Nullable, ProfileView, UpdateProfileInput } from "@app/shared";

import { UpdateProfileInputSchema } from "@app/shared";
import { z } from "zod";

import { assertNever } from "@/lib/assert-never";
import { emptyToNull } from "@/lib/empty-to-null";

const profileFields = UpdateProfileInputSchema.shape;

export const PROFILE_NICKNAME_TAKEN = "nicknameTaken";

export const ProfileFormSchema = z.object({
  bio: z.string().transform(emptyToNull).pipe(profileFields.bio.unwrap()),
  name: profileFields.name.unwrap(),
  nickname: z.string().transform(emptyToNull).pipe(profileFields.nickname.unwrap()),
});

const PROFILE_FORM_FIELDS = ["bio", "name", "nickname"] as const satisfies ProfileFormField[];

export type ProfileFieldIssue =
  | "bioTooLong"
  | "htmlNotAllowed"
  | "invalid"
  | "nameLength"
  | "nicknameFormat"
  | "nicknameLength"
  | "nicknameTaken";

export type ProfileFormField = keyof ProfileFormInput;

export type ProfileFormInput = z.input<typeof ProfileFormSchema>;

export type ProfileFormValues = z.output<typeof ProfileFormSchema>;

type SavedProfileFields = Pick<ProfileView, ProfileFormField>;

export function changedProfileFields({
  initial,
  values,
}: {
  initial: ProfileView;
  values: ProfileFormValues;
}): UpdateProfileInput {
  return {
    ...(values.bio === initial.bio ? {} : { bio: values.bio }),
    ...(values.name === initial.name ? {} : { name: values.name }),
    ...(values.nickname === initial.nickname ? {} : { nickname: values.nickname }),
  };
}

export function hasProfileChanges({
  initial,
  values,
}: {
  initial: SavedProfileFields;
  values: ProfileFormInput;
}): boolean {
  return PROFILE_FORM_FIELDS.some((field) => {
    if (isSameText({ saved: initial[field], value: values[field] })) return false;
    const parsed = ProfileFormSchema.shape[field].safeParse(values[field]);
    return !parsed.success || parsed.data !== initial[field];
  });
}

export function isProfilePatchSaved({
  patch,
  saved,
}: {
  patch: UpdateProfileInput;
  saved: SavedProfileFields;
}): boolean {
  return PROFILE_FORM_FIELDS.every(
    (field) => patch[field] === undefined || patch[field] === saved[field],
  );
}

export function profileFieldIssue({
  field,
  type,
}: {
  field: ProfileFormField;
  type: string;
}): ProfileFieldIssue {
  if (type === PROFILE_NICKNAME_TAKEN) return "nicknameTaken";
  if (type === "custom") return "htmlNotAllowed";
  if (type === "invalid_format" && field === "nickname") return "nicknameFormat";
  if (type !== "too_small" && type !== "too_big") return "invalid";

  switch (field) {
    case "bio":
      return "bioTooLong";
    case "name":
      return "nameLength";
    case "nickname":
      return "nicknameLength";
    default:
      return assertNever(field);
  }
}

export function profileFormSchemaFor({ bio, name, nickname }: SavedProfileFields) {
  const { shape } = ProfileFormSchema;
  return z.object({
    bio: validatedWhenChanged({ saved: bio, schema: shape.bio }),
    name: validatedWhenChanged({ saved: name, schema: shape.name }),
    nickname: validatedWhenChanged({ saved: nickname, schema: shape.nickname }),
  });
}

export function toProfileFormInput(profile: ProfileView): ProfileFormInput {
  return {
    bio: profile.bio ?? "",
    name: profile.name,
    nickname: profile.nickname ?? "",
  };
}

function isSameText({ saved, value }: { saved: Nullable<string>; value: string }): boolean {
  return value.trim() === (saved ?? "").trim();
}

function validatedWhenChanged<Saved extends Nullable<string>>({
  saved,
  schema,
}: {
  saved: Saved;
  schema: z.ZodType<Saved, string>;
}) {
  return z.string().transform((value, context): Saved => {
    if (isSameText({ saved, value })) return saved;
    const parsed = schema.safeParse(value);
    if (parsed.success) return parsed.data;
    for (const issue of parsed.error.issues) context.addIssue({ ...issue });
    return z.NEVER;
  });
}
