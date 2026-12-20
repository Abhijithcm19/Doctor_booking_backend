import mongoose from "mongoose";

// A signup waiting for OTP verification
const PendingSignupSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  otp: { type: String, required: true },
  registrationData: { type: Object, required: true },
  // MongoDB deletes the document once this time has passed
  expiresAt: { type: Date, required: true, expires: 0 },
});

export default mongoose.model("PendingSignup", PendingSignupSchema);
