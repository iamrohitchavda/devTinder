import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      default: "",
      trim: true,
      maxlength: 2000,
    },
    imageData: {
      type: String,
      default: null,
      maxlength: 2100000,
    },
    mediaUrl: {
      type: String,
      default: null,
      maxlength: 2048,
    },
    readAt: {
      type: Date,
      default: null,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    receiverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true },
);

messageSchema.add({
  chatId: { type: mongoose.Schema.Types.ObjectId, required: true },
});
messageSchema.index({ chatId: 1, createdAt: 1, _id: 1 });

export default mongoose.model("Message", messageSchema);
