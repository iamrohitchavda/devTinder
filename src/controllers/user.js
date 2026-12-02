import ConnectionRequest from "../models/connectionRequest.js";
import User from "../models/user.js";
import { success } from "../utils/appError.js";
import { PUBLIC_USER_FIELDS } from "../constants/user.js";

export const userConnections = async (req, res) => {
    const loggedInUser = req.user;

    const connections = await ConnectionRequest.find({
      $or: [
        { fromUserId: loggedInUser._id, status: "accepted" },
        { toUserId: loggedInUser._id, status: "accepted" }
      ]
    })
      .populate("fromUserId toUserId", PUBLIC_USER_FIELDS);

    const data = connections.map((row) => {
      if (row.fromUserId._id.equals(loggedInUser._id)) {
        return row.toUserId;
      } else {
        return row.fromUserId;
      }
    });

    return success(res, 200, "Connections fetched successfully", data);
};

export const feed = async (req, res) => {
    const loggedInUser = req.user;
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 10, 1), 50);
    const skip = (page - 1) * limit;

    const connectionRequestsSent = await ConnectionRequest.find({
      $or: [
        { fromUserId: loggedInUser._id },
        {
          toUserId: loggedInUser._id,
          status: { $in: ["accepted", "ignored", "rejected"] },
        },
      ],
    });

    const hideUserFromFeed = new Set();
    connectionRequestsSent.forEach((request) => {
      hideUserFromFeed.add(request.fromUserId.toString());
      hideUserFromFeed.add(request.toUserId.toString());
    });

    const users = await User.find({
      $and: [
        { _id: { $ne: loggedInUser._id } },
        { _id: { $nin: Array.from(hideUserFromFeed) } }
      ]
    })
      .select(PUBLIC_USER_FIELDS)
      .sort({ _id: 1 })
      .skip(skip)
      .limit(limit);

    return success(res, 200, "Feed fetched successfully", users);
};
