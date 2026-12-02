import { test } from "node:test";
import assert from "node:assert/strict";
import User from "../src/models/user.js";
import { uploadProfileImage } from "../src/controllers/upload.js";

test("profile rejects more than three photos", () => {
  const user = new User({
    firstName: "Test",
    email: "test@example.com",
    password: "ValidPass1!",
    photoUrls: Array.from(
      { length: 4 },
      (_, i) => `https://example.com/${i}.jpg`,
    ),
  });
  assert.match(user.validateSync().errors.photoUrls.message, /3/);
});

test("image upload rejects bytes that do not match the content type", async () => {
  const saved = { ...process.env };
  Object.assign(process.env, {
    CLOUDINARY_CLOUD_NAME: "demo",
    CLOUDINARY_API_KEY: "key",
    CLOUDINARY_API_SECRET: "secret",
  });
  try {
    await assert.rejects(
      uploadProfileImage(
        {
          headers: { "content-type": "image/png" },
          body: Buffer.from("not an image"),
        },
        {},
      ),
      { statusCode: 400 },
    );
  } finally {
    for (const key of [
      "CLOUDINARY_CLOUD_NAME",
      "CLOUDINARY_API_KEY",
      "CLOUDINARY_API_SECRET",
    ]) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
});
