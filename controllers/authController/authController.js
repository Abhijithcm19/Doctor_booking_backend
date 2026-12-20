import UserModel from "../../models/UserSchema.js";
import DoctorModel from "../../models/DoctorSchema.js";
import PendingSignup from "../../models/PendingSignupSchema.js";
import { sendOtpEmail, registerMail } from "../../helpers/mailer.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import otpGenerator from "otp-generator";
import dotenv from "dotenv";
dotenv.config();

const OTP_VALID_MS = 10 * 60 * 1000;
const MAX_RESET_ATTEMPTS = 5;
const MAIL_FAILED = "Could not send the OTP email. Please try again later";

// Doctors and patients are separate collections. Update whichever account
// matches; doctors come first, as in login
async function updateAccount(filter, update) {
  const options = { new: true };

  return (
    (await DoctorModel.findOneAndUpdate(filter, update, options).select(
      "+resetOTP"
    )) ||
    (await UserModel.findOneAndUpdate(filter, update, options).select(
      "+resetOTP"
    ))
  );
}

export function generateToken(user) {
  const token = jwt.sign(
    {
      userId: user._id,
      email: user.email,
      role: user.role,
    },
    process.env.JWT_SECRET,
    { expiresIn: "15d" }
  );

  return token;
}

export async function login(req, res) {
  const { email } = req.body;

  try {
    let user = null;

    const patient = await UserModel.findOne({ email });
    const doctor = await DoctorModel.findOne({ email });

    if (patient) {
      user = patient;
    }
    if (doctor) {
      user = doctor;
    }

    if (!user) {
      return res.status(404).json({ message: "user not found " });
    }

    const isPasswordMatch = await bcrypt.compare(
      req.body.password,
      user.password
    );

    if (!isPasswordMatch) {
      return res
        .status(401)
        .json({ status: false, message: "Invalid credentials" });
    }

    if (user.isBlocked) {
      return res
        .status(403)
        .json({ status: false, message: "Your account has been blocked" });
    }

    const token = generateToken(user);

    const { password, role, appointment, ...rest } = user._doc;

    res.status(200).json({
      status: true,
      message: "Successfully login",
      role,
      token,
      data: { ...rest },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: false, message: "fail to login" });
  }
}

/////////////////////////////////////////////////////

export async function register(req, res) {
  try {
    const { name, password, photo, email, role, gender } = req.body;

    if (typeof email !== "string" || !email) {
      return res.status(400).send({ error: "Email is required" });
    }

    const existingUserPatient = await UserModel.findOne({
      $or: [{ name }, { email }],
    });
    const existingUserDoctor = await DoctorModel.findOne({
      $or: [{ name }, { email }],
    });

    if (role === "patient" && existingUserDoctor) {
      return res
        .status(400)
        .send({ error: "Email or username already exists " });
    }

    if (role === "doctor" && existingUserPatient) {
      return res
        .status(400)
        .send({ error: "Email or username already exists " });
    }

    const registrationData = {
      name,
      password: await bcrypt.hash(password, 10),
      photo,
      email,
      role,
      gender,
    };

    const otp = otpGenerator.generate(6, {
      lowerCaseAlphabets: false,
      upperCaseAlphabets: false,
      specialChars: false,
    });

    // One pending signup per email, so simultaneous signups don't mix
    await PendingSignup.findOneAndUpdate(
      { email },
      { $set: { otp, registrationData, expiresAt: Date.now() + OTP_VALID_MS } },
      { upsert: true }
    );

    console.log("OTP code:", otp);
    if (!(await sendOtpEmail(email, otp))) {
      return res.status(502).send({ error: MAIL_FAILED });
    }

    return res.status(200).send({ msg: "OTP sent to your email" });
  } catch (error) {
    console.error("Error during registration:", error);
    return res.status(500).send({ error: "Internal server error" });
  }
}

export async function verifyOTP(req, res) {
  try {
    const { email, otp } = req.body;

    if (typeof email !== "string" || typeof otp !== "string") {
      return res.status(400).send({ error: "Invalid OTP" });
    }

    const pending = await PendingSignup.findOne({
      email,
      expiresAt: { $gt: Date.now() },
    });

    if (!pending || pending.otp !== otp) {
      return res.status(400).send({ error: "Invalid OTP" });
    }

    const registrationData = pending.registrationData;

    const { role } = registrationData;

    let newUser;
    if (role === "patient") {
      newUser = new UserModel(registrationData);
    } else if (role === "doctor") {
      newUser = new DoctorModel(registrationData);
    } else {
      return res.status(400).send({ error: "Invalid role" });
    }

    await newUser.save();
    await pending.deleteOne();

    return res
      .status(200)
      .send({ msg: "OTP verified successfully and user registered" });
  } catch (error) {
    console.error("Error during OTP verification:", error);
    return res.status(500).send({ error: "Internal server error" });
  }
}

export async function resendOTP(req, res) {
  try {
    const email = req.body.email;

    if (typeof email !== "string") {
      return res.status(400).send({ error: "Email is required" });
    }

    const newOTP = otpGenerator.generate(6, {
      lowerCaseAlphabets: false,
      upperCaseAlphabets: false,
      specialChars: false,
    });

    const pending = await PendingSignup.findOneAndUpdate(
      { email, expiresAt: { $gt: Date.now() } },
      { $set: { otp: newOTP, expiresAt: Date.now() + OTP_VALID_MS } }
    );

    if (!pending) {
      return res
        .status(404)
        .send({ error: "Signup expired. Please sign up again" });
    }

    console.log("New OTP code:", newOTP);
    if (!(await sendOtpEmail(email, newOTP))) {
      return res.status(502).send({ error: MAIL_FAILED });
    }

    return res.status(200).send({ msg: "New OTP sent to your email" });
  } catch (error) {
    console.error("Error resending OTP:", error);
    return res.status(500).send({ error: "Internal server error" });
  }
}

export async function deleteAccount(req, res) {
  const { email, password, role } = req.body;

  try {
    let user = null;
  
    if (role === "patient") {
      user = await UserModel.findOne({ email });
    } else if (role === "doctor") {
      user = await DoctorModel.findOne({ email });
    }
  
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
  
    const isPasswordMatch = await bcrypt.compare(password, user.password);
  
    if (!isPasswordMatch) {
      return res.status(401).json({ message: "Invalid credentials" });
    }
  
    await user.deleteOne();

    res.status(200).json({ message: "Account deleted successfully" });
  } catch (error) {
    console.error("Error during account deletion:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

export async function forgotPassword(req, res) {
  try {
    const { email } = req.body;

    if (typeof email !== "string" || !email) {
      return res.status(400).send({ error: "Email is required" });
    }

    const otp = otpGenerator.generate(6, {
      lowerCaseAlphabets: false,
      upperCaseAlphabets: false,
      specialChars: false,
    });

    const account = await updateAccount(
      { email },
      {
        $set: {
          resetOTP: otp,
          resetOTPExpiration: Date.now() + 5 * 60 * 1000,
          resetOTPAttempts: 0,
        },
      }
    );

    if (!account) {
      return res.status(404).send({ error: "User not found" });
    }

    console.log("otp: ", otp);

    if (!(await sendOtpEmail(email, otp))) {
      return res.status(502).send({ error: MAIL_FAILED });
    }

    return res.status(200).send({ msg: "OTP sent to your email" });
  } catch (error) {
    console.error("Error sending OTP:", error);
    return res
      .status(500)
      .send({ error: error.message || "Internal server error" });
  }
}

export async function resetPassword(req, res) {
  try {
    const { email, otp, newPassword } = req.body;

    if (
      typeof email !== "string" ||
      typeof otp !== "string" ||
      typeof newPassword !== "string" ||
      !newPassword
    ) {
      return res
        .status(400)
        .send({ error: "Email, OTP and new password are required" });
    }

    // Count every try, so the OTP can't be guessed
    const account = await updateAccount(
      {
        email,
        resetOTPExpiration: { $gt: Date.now() },
        resetOTPAttempts: { $lt: MAX_RESET_ATTEMPTS },
      },
      { $inc: { resetOTPAttempts: 1 } }
    );

    if (!account || account.resetOTP !== otp) {
      return res.status(400).send({ error: "Invalid or expired OTP" });
    }

    await account.constructor.updateOne(
      { _id: account._id },
      {
        $set: { password: await bcrypt.hash(newPassword, 10) },
        $unset: { resetOTP: 1, resetOTPExpiration: 1, resetOTPAttempts: 1 },
      }
    );

    return res.status(200).send({ msg: "Password reset successfully" });
  } catch (error) {
    console.error("Error resetting password:", error);
    return res.status(500).send({ error: "Internal server error" });
  }
}
