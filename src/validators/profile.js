import User from "../models/user.js";
import validator from "validator";
import { PASSWORD_MESSAGE, PASSWORD_OPTIONS } from "../constants/auth.js";
export const validateEditProfile = (req) => {
  const data = req.body || {};
  const allowedFields = [
    "firstName",
    "lastName",
    "age",
    "interests",
    "job",
    "location",
    "relationshipGoal",
    "gender",
    "photoUrl",
    "photoUrls",
    "skills",
    "bio",
    "githubUrl",
    "portfolioUrl",
    "projects",
    "collaborationRoles",
    "availability",
    "profilePrompts",
  ];

  const isEditAllowed = Object.keys(data).every((key) =>
    allowedFields.includes(key),
  );

  if (!isEditAllowed) return "Invalid fields in profile update";
  if (
    "interests" in data &&
    (!Array.isArray(data.interests) ||
      data.interests.some((item) => typeof item !== "string"))
  )
    return "Interests must be a list of text values";
  for (const field of ["job", "location", "relationshipGoal"]) {
    if (field in data && typeof data[field] !== "string")
      return `${field} must be text`;
  }
  if (
    "age" in data &&
    data.age !== null &&
    data.age !== "" &&
    (typeof data.age !== "number" ||
      !Number.isInteger(data.age) ||
      data.age < 1 ||
      data.age > 120)
  )
    return "Age must be a whole number between 1 and 120";
  return null;
};

export const validatePasswordUpdate = async (req) => {
  const { existingPassword, newPassword } = req.body || {};
  const user = req.user;
  if (
    !existingPassword ||
    (existingPassword && typeof existingPassword !== "string") ||
    existingPassword.trim() === ""
  ) {
    return "Existing password is required";
  }
  if (!newPassword) {
    return "New password is required";
  }

  if (existingPassword === newPassword) {
    return "New password must be different from the existing password";
  }

  const loggedInUser = await User.findOne({ email: user.email }).select(
    "+password",
  );

  const isExisistingPasswordValid =
    await loggedInUser.comparePassword(existingPassword);

  if (!isExisistingPasswordValid) {
    return "Existing password is incorrect";
  }

  if (!validator.isStrongPassword(newPassword, PASSWORD_OPTIONS)) {
    return PASSWORD_MESSAGE;
  }

  return null;
};
