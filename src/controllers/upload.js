import crypto from "crypto";
import { AppError, success } from "../utils/appError.js";

const uploadImage = async (req, res, folder) => {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } =
    process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new AppError("Image upload is not configured", 503);
  }

  const file = req.body;
  const type = req.headers["content-type"]?.split(";")[0];
  const signatures = {
    "image/jpeg": (b) =>
      b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
    "image/png": (b) =>
      b.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")),
    "image/gif": (b) =>
      ["GIF87a", "GIF89a"].includes(b.subarray(0, 6).toString()),
    "image/webp": (b) =>
      b.subarray(0, 4).toString() === "RIFF" &&
      b.subarray(8, 12).toString() === "WEBP",
  };
  if (!Buffer.isBuffer(file) || !signatures[type]?.(file)) {
    throw new AppError("Choose a valid JPEG, PNG, GIF or WebP image", 400);
  }

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = crypto
    .createHash("sha1")
    .update(`folder=${folder}&timestamp=${timestamp}${CLOUDINARY_API_SECRET}`)
    .digest("hex");
  const form = new FormData();
  form.append("file", new Blob([file], { type }), "image");
  form.append("api_key", CLOUDINARY_API_KEY);
  form.append("timestamp", timestamp);
  form.append("folder", folder);
  form.append("signature", signature);
  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUDINARY_CLOUD_NAME)}/image/upload`,
    {
      method: "POST",
      body: form,
    },
  );
  const result = await response.json();
  if (!response.ok || !result.secure_url) {
    console.error("Cloudinary upload failed:", result.error?.message);
    throw new AppError("Image upload failed. Please try again.", 502);
  }
  return success(res, 201, "Image uploaded", { url: result.secure_url });
};

export const uploadChatImage = (req, res) =>
  uploadImage(req, res, "devtinder/chat");
export const uploadProfileImage = (req, res) =>
  uploadImage(req, res, "devtinder/profiles");
