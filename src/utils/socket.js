import Message from "../models/message.js";
import { allowedOrigins } from "../config/cors.js";
import { Server } from "socket.io";
import crypto from "crypto";
import Chat from "../models/chat.js";
import JWT from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../models/user.js";
import ConnectionRequest from "../models/connectionRequest.js";

let io;

export const emitMatchCreated = (events) => {
  if (!io) return;

  events.forEach(({ userId, data }) => {
    io.to(`user:${userId}`).emit("match-created", data);
  });
};

export const emitMessageUnsent = (senderId, receiverId, messageId) => {
  if (!io) return;

  io.to(getHashedRoomId(senderId, receiverId)).emit("messageUnsent", {
    messageId,
  });
};

const getHashedRoomId = (sender, receiver) => {
  return crypto
    .createHash("sha256")
    .update([sender, receiver].sort().join("&"))
    .digest("hex");
};

const getTokenFromCookies = (cookieHeader = "") =>
  cookieHeader
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith("token="))
    ?.slice("token=".length);

const areAcceptedConnections = async (userId, receiverId) =>
  ConnectionRequest.exists({
    $or: [
      { fromUserId: userId, toUserId: receiverId, status: "accepted" },
      { fromUserId: receiverId, toUserId: userId, status: "accepted" },
    ],
  });

export const initalizeSocket = (server) => {
  io = new Server(server, {
    maxHttpBufferSize: 2100000,
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });

  const userOnlineList = new Map();
  const broadcastPresence = async () => {
    for (const userId of userOnlineList.keys()) {
      const connections = await ConnectionRequest.find({
        status: "accepted",
        $or: [{ fromUserId: userId }, { toUserId: userId }],
      });
      const visible = {};
      for (const connection of connections) {
        const partnerId =
          String(connection.fromUserId) === userId
            ? String(connection.toUserId)
            : String(connection.fromUserId);
        if (userOnlineList.has(partnerId)) visible[partnerId] = true;
      }
      io.to(`user:${userId}`).emit("status-changed", {
        userOnlineList: visible,
      });
    }
  };

  io.use(async (socket, next) => {
    try {
      const token = getTokenFromCookies(socket.handshake.headers.cookie);
      if (!token) {
        return next(new Error("Authentication required"));
      }

      const { _id } = JWT.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(_id).select("firstName lastName");
      if (!user) {
        return next(new Error("User not found"));
      }

      socket.data.user = {
        id: user._id.toString(),
        name: `${user.firstName} ${user.lastName || ""}`.trim(),
      };
      next();
    } catch {
      next(new Error("Authentication failed"));
    }
  });

  io.on("connection", (socket) => {
    // Socket.IO does not forward rejected event promises to Express.
    const registerSocketHandler = (event, handler) => {
      socket.on(event, async (...args) => {
        try {
          await handler(...args);
        } catch (error) {
          console.error(`Socket event ${event} failed:`, error);
          socket.emit("chat-error", {
            message: "Unable to complete this action. Please try again.",
          });
        }
      });
    };
    const senderId = socket.data.user.id;
    const markOnline = () => {
      const sockets = userOnlineList.get(senderId) || new Set();
      sockets.add(socket.id);
      userOnlineList.set(senderId, sockets);
    };
    socket.join(`user:${senderId}`);

    registerSocketHandler("goOnline", () => {
      markOnline();
      return broadcastPresence();
    });

    registerSocketHandler("joinChat", async ({ receiverId }) => {
      if (!mongoose.isValidObjectId(receiverId)) {
        return socket.emit("chat-error", { message: "Invalid receiver ID" });
      }

      if (!(await areAcceptedConnections(senderId, receiverId))) {
        return socket.emit("chat-error", {
          message: "You can only chat with accepted connections.",
        });
      }

      const roomId = getHashedRoomId(senderId, receiverId);
      socket.join(roomId);
      markOnline();

      return broadcastPresence();
    });
    registerSocketHandler("sendMessage", async ({ text, imageData, mediaUrl, receiverId }) => {
      try {
        const hasText = typeof text === "string" && text.trim();
        const isValidImage =
          typeof imageData === "string" &&
          /^data:image\/(jpeg|png|webp|gif);base64,/.test(imageData) &&
          imageData.length <= 2100000;
        const isValidMediaUrl =
          typeof mediaUrl === "string" &&
          /^https?:\/\/[^\s]+$/i.test(mediaUrl) &&
          mediaUrl.length <= 2048;

        if (
          !mongoose.isValidObjectId(receiverId) ||
          (!hasText && !isValidImage && !isValidMediaUrl) ||
          (typeof text === "string" && text.length > 2000) ||
          (imageData && !isValidImage) ||
          (mediaUrl && !isValidMediaUrl)
        ) {
          return socket.emit("chat-error", {
            message: "Send text or an image up to 1.5 MB.",
          });
        }

        if (!(await areAcceptedConnections(senderId, receiverId))) {
          return socket.emit("chat-error", {
            message: "You can only chat with accepted connections.",
          });
        }

        let chat = await Chat.findOne({
          participants: { $all: [senderId, receiverId] },
        });

        if (!chat) {
          chat = await Chat.create({
            participants: [senderId, receiverId],
          });
        }

        const message = await Message.create({
          chatId: chat._id,
          text: hasText ? text.trim() : "",
          imageData: isValidImage ? imageData : null,
          mediaUrl: isValidMediaUrl ? mediaUrl : null,
          senderId,
          receiverId,
        });

        const roomId = getHashedRoomId(senderId, receiverId);
        io.to(roomId).emit("messageReceived", {
          _id: message._id,
          text: message.text,
          imageData: message.imageData,
          mediaUrl: message.mediaUrl,
          senderId,
          createdAt: message.createdAt,
          receiverId,
          senderName: socket.data.user.name,
        });
      } catch (error) {
        console.error("Message send failed:", error);
        socket.emit("chat-error", {
          message: "Unable to send message. Please try again.",
        });
      }
    });

    registerSocketHandler("markMessageDelivered", async ({ messageId, receiverId }) => {
      if (
        !mongoose.isValidObjectId(messageId) ||
        !mongoose.isValidObjectId(receiverId) ||
        !(await areAcceptedConnections(senderId, receiverId))
      ) {
        return;
      }

      const chat = await Chat.findOne({
        participants: { $all: [senderId, receiverId] },
      });
      const message =
        chat && (await Message.findOne({ _id: messageId, chatId: chat._id }));

      // Only the intended recipient can confirm delivery of a message.
      if (
        !message ||
        message.receiverId.toString() !== senderId ||
        message.senderId.toString() !== receiverId ||
        message.deliveredAt
      ) {
        return;
      }

      message.deliveredAt = new Date();
      await message.save();
      io.to(getHashedRoomId(senderId, receiverId)).emit("messageDelivered", {
        messageId,
        deliveredAt: message.deliveredAt,
      });
    });

    registerSocketHandler("typingStart", async ({ receiverId }) => {
      if (
        !mongoose.isValidObjectId(receiverId) ||
        !(await areAcceptedConnections(senderId, receiverId))
      ) {
        return;
      }

      io.to(getHashedRoomId(senderId, receiverId)).emit("typingStarted", {
        senderId,
      });
    });

    registerSocketHandler("typingStop", async ({ receiverId }) => {
      if (
        !mongoose.isValidObjectId(receiverId) ||
        !(await areAcceptedConnections(senderId, receiverId))
      ) {
        return;
      }

      io.to(getHashedRoomId(senderId, receiverId)).emit("typingStopped", {
        senderId,
      });
    });

    registerSocketHandler("markMessagesRead", async ({ receiverId }) => {
      if (
        !mongoose.isValidObjectId(receiverId) ||
        !(await areAcceptedConnections(senderId, receiverId))
      ) {
        return;
      }

      const chat = await Chat.findOne({
        participants: { $all: [senderId, receiverId] },
      });
      if (!chat) return;

      const readAt = new Date();
      const unread = await Message.find({
        chatId: chat._id,
        senderId: receiverId,
        readAt: null,
      }).select("_id");
      const messageIds = unread.map((message) => message._id.toString());
      if (!messageIds.length) return;
      await Message.updateMany(
        { _id: { $in: messageIds }, readAt: null },
        { $set: { readAt } },
      );
      io.to(getHashedRoomId(senderId, receiverId)).emit("messagesRead", {
        readerId: senderId,
        messageIds,
        readAt,
      });
    });

    registerSocketHandler("disconnect", () => {
      const sockets = userOnlineList.get(senderId);
      sockets?.delete(socket.id);
      if (sockets?.size === 0) userOnlineList.delete(senderId);
      return broadcastPresence();
    });
  });
};
