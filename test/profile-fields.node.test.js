import { test } from "node:test";
import assert from "node:assert/strict";
import User from "../src/models/user.js";
import { validateEditProfile } from "../src/validators/profile.js";

const createUser = (fields) =>
  new User({
    firstName: "Test",
    email: "test@example.com",
    password: "ValidPass1!",
    ...fields,
  });

test("accepts profile details and the weekend prompt", () => {
  const user = createUser({
    age: 25,
    job: "Engineer",
    location: "Pune",
    interests: ["Music", "Hiking"],
    relationshipGoal: "friendship",
    profilePrompts: [{ promptId: "weekend", answer: "A long hike" }],
  });
  assert.equal(user.validateSync(), undefined);
});

test("rejects invalid ages, duplicate interests, goals and extra prompts", () => {
  const user = createUser({
    age: 121,
    interests: ["Music", "music"],
    relationshipGoal: "invalid",
    profilePrompts: ["build", "debug", "learn", "weekend"].map((promptId) => ({
      promptId,
      answer: "Answer",
    })),
  });
  const errors = user.validateSync().errors;
  for (const field of [
    "age",
    "interests",
    "relationshipGoal",
    "profilePrompts",
  ])
    assert.ok(errors[field], `${field} should be invalid`);
});

test("profile edit rejects non-text interest values", () => {
  assert.match(validateEditProfile({ body: { interests: [42] } }), /Interests/);
});
