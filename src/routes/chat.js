import express from "express";
import auth from "../middlewares/auth.js";
import {
  clearChatForCurrentUser,
  getChats,
  unsendMessage,
} from "../controllers/chat.js";
import { isUserAlreadyFriendForChat } from "../validators/chat.js";
import { uploadChatImage } from "../controllers/upload.js";

const chatRouter = express.Router();

chatRouter.post(
  "/chat/:receiverId/image",
  auth,
  isUserAlreadyFriendForChat,
  express.raw({
    type: ["image/jpeg", "image/png", "image/webp", "image/gif"],
    limit: "1500000b",
  }),
  uploadChatImage,
);

chatRouter.get("/chat/:receiverId", auth, isUserAlreadyFriendForChat, getChats);
chatRouter.delete(
  "/chat/:receiverId",
  auth,
  isUserAlreadyFriendForChat,
  clearChatForCurrentUser,
);
chatRouter.delete(
  "/chat/:receiverId/messages/:messageId",
  auth,
  isUserAlreadyFriendForChat,
  unsendMessage,
);

export default chatRouter;
