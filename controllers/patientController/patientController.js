import mongoose from "mongoose";
import bcrypt from "bcrypt";
import UserModel from "../../models/UserSchema.js";
import BookingModel from "../../models/BookingSchema.js";
import DoctorModel from "../../models/DoctorSchema.js";
import ContactForm from "../../models/ContactSchema.js";
import { pickFields } from "../../helpers/pickFields.js";

import dotenv from "dotenv";
dotenv.config();

export async function verifyUser(req, res, next) {
  try {
    const { email } = req.method == "GET" ? req.query : req.body;

    let exist = await UserModel.findOne({ email });
    if (!exist) return res.status(404).send({ error: "Cantfind User" });
    next();
  } catch (error) {
    return res.status(404).send({ error: "Authentication Error" });
  }
}

// Fields a patient may change on their own profile (never role, isBlocked, ...)
const EDITABLE_USER_FIELDS = ["name", "phone", "photo", "gender", "bloodType"];

export async function updateUser(req, res) {
  const id = req.params.id;

  if (id !== req.userId) {
    return res
      .status(403)
      .send({ success: false, message: "You can only update your own profile" });
  }

  try {
    const updates = pickFields(req.body, EDITABLE_USER_FIELDS);

    // An empty password field means "keep the current password"
    const { password } = req.body;
    if (password) {
      if (typeof password !== "string" || password.length < 8) {
        return res.status(400).send({
          success: false,
          message: "Password should be at least 8 characters",
        });
      }
      updates.password = await bcrypt.hash(password, 10);
    }

    const updateUser = await UserModel.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true }
    ).select("-password");

    if (!updateUser) {
      return res
        .status(404)
        .send({ success: false, message: "User not found" });
    }

    res
      .status(200)
      .send({ success: true, msg: "Record Updated...!", data: updateUser });
  } catch (error) {
    res
      .status(500)
      .send({ msg: "failed to Updated...!", message: "Failed to update profile" });
  }
}

export async function deleteUser(req, res) {
  const id = req.params.id;
  try {
    await UserModel.findByIdAndDelete(id);

    res.status(200).send({ success: true, msg: "Record deleted...!" });
  } catch (error) {
    res.status(500).send({ msg: "failed to delete...!" });
  }
}

export async function getSingleUser(req, res) {
  const id = req.params.id;
  try {
    const user = await UserModel.findById(id).select("-password");

    res.status(200).send({ success: true, msg: "User Found...!", data: user });
  } catch (error) {
    res.status(404).send({ msg: "no user found...!" });
  }
}

export async function getAllUser(req, res) {
  try {
    const users = await UserModel.find({}).select("-password");

    if (users && users.length > 0) {
      res
        .status(200)
        .send({ success: true, msg: "Users Found...!", data: users });
    } else {
      res.status(404).send({ success: false, msg: "No users found...!" });
    }
  } catch (error) {
    res.status(500).send({ success: false, msg: "Failed to fetch users...!" });
  }
}

export const getUserProfile = async (req, res) => {
  const userId = req.userId;
  try {
    const user = await UserModel.findById(userId);

    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const { password, ...rest } = user._doc;
    res
      .status(200)
      .json({
        success: true,
        message: "Profile info is getting",
        data: { ...rest },
      });
  } catch (err) {
    return res
      .status(500)
      .json({ success: false, message: "Something went wrong can't get" });
  }
};

export const getUserAppointments = async (req, res) => {
  try {
    const userId = req.params.userId;

    const bookings = await BookingModel.aggregate([
      {
        $match: { user: new mongoose.Types.ObjectId(userId) },
      },
      {
        $lookup: {
          from: "doctors",
          localField: "doctor",
          foreignField: "_id",
          // Only what the bookings page shows, never the password hash
          pipeline: [{ $project: { name: 1, photo: 1, qualifications: 1 } }],
          as: "doctorDetails",
        },
      },
      { $project: { slotKeys: 0, razorpay_signature: 0 } },
    ]);

    if (!bookings || bookings.length === 0) {
      return res
        .status(404)
        .json({ message: "No bookings found for this user" });
    }

    res.status(200).json(bookings);
  } catch (error) {
    console.error("Error fetching bookings:", error);
    res
      .status(500)
      .json({ message: "Failed to fetch bookings", error: error.message });
  }
};

export const getAllNotification = async (req, res) => {
  try {
    const user = await UserModel.findById(req.userId).select("-password");
    const seennotification = user.seennotification;
    const notification = user.notification;
    seennotification.push(...notification);
    user.notification = [];
    user.seennotification = notification;
    const updateUser = await user.save();
    res.status(200).send({
      success: true,
      message: "all notification marked as read",
      data: updateUser,
    });
  } catch (error) {
    res.status(500).send({
      message: "Error in notfication",
      success: false,
      error,
    });
  }
};

export const submitContactForm = async (req, res) => {
  try {
    const { email, subject, message } = req.body;

    const newFormEntry = new ContactForm({
      email,
      subject,
      message,
    });
    await newFormEntry.save();

    res
      .status(201)
      .json({ success: true, message: "Form submitted successfully" });
  } catch (error) {
    res.status(500).json({ success: false, message: "Error submitting form" });
  }
};
