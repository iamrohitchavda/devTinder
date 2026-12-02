import mongoose from "mongoose";

const chatSchema = new mongoose.Schema({
  participants: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  ],
  clearedAtBy: [
    {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
      clearedAt: {
        type: Date,
        required: true,
      },
    },
  ],
});

const Chat = mongoose.model("Chat", chatSchema);

export default Chat;
