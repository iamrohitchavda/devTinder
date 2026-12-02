import Message from "../models/message.js";
import Chat from "../models/chat.js";
import mongoose from "mongoose";
import User from "../models/user.js";
import { PUBLIC_USER_FIELDS } from "../constants/user.js";
import { AppError, success } from "../utils/appError.js";
import { emitMessageUnsent } from "../utils/socket.js";

export const getChats = async (req, res) => {
  const { receiverId } = req.params;
  const senderId = req.user._id;
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(
    Math.max(Number.parseInt(req.query.limit, 10) || 50, 1),
    100,
  );
  const skip = (page - 1) * limit;

  let chat = await Chat.findOne({
    participants: { $all: [senderId, receiverId] },
  });

  if (!chat) {
    chat = await Chat.create({
      participants: [senderId, receiverId],
    });
  }

  const clearedAt = (chat.clearedAtBy || []).find(
    ({ userId }) => userId.toString() === senderId.toString(),
  )?.clearedAt;
  const filter = { chatId: chat._id };
  if (clearedAt) filter.createdAt = { $gt: clearedAt };
  const [messages, total] = await Promise.all([
    Message.find(filter)
      .sort({ createdAt: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .populate("senderId", "firstName lastName"),
    Message.countDocuments(filter),
  ]);
  const partner = await User.findById(receiverId).select(PUBLIC_USER_FIELDS);

  return success(res, 200, "Chat fetched successfully", {
    partner,
    messages,
    pagination: {
      page,
      limit,
      total,
      hasMore: skip + messages.length < total,
    },
  });
};

export const clearChatForCurrentUser = async (req, res) => {
  const { receiverId } = req.params;
  const userId = req.user._id;

  const chat = await Chat.findOne({
    participants: { $all: [userId, receiverId] },
  });

  if (chat) {
    chat.clearedAtBy = (chat.clearedAtBy || []).filter(
      ({ userId: clearedUserId }) =>
        clearedUserId.toString() !== userId.toString(),
    );
    chat.clearedAtBy.push({ userId, clearedAt: new Date() });
    await chat.save();
  }

  return success(res, 200, "Chat deleted for you");
};

export const unsendMessage = async (req, res, next) => {
  const { receiverId, messageId } = req.params;
  const senderId = req.user._id;

  if (!mongoose.isValidObjectId(messageId)) {
    return next(new AppError("Invalid message ID", 400));
  }

  const chat = await Chat.findOne({
    participants: { $all: [senderId, receiverId] },
  });

  const message =
    chat && (await Message.findOne({ _id: messageId, chatId: chat._id }));
  if (!message || message.senderId.toString() !== senderId.toString()) {
    return next(new AppError("Message not found", 404));
  }

  await message.deleteOne();
  emitMessageUnsent(senderId, receiverId, messageId);

  return success(res, 200, "Message unsent");
};
