import BookingModel from "../../models/BookingSchema.js";
import DoctorModel from "../../models/DoctorSchema.js";
import Razorpay from "razorpay";
import crypto from "crypto";
import mongoose from "mongoose";
import dotenv from "dotenv";
import {
  getAppointmentDate,
  getEndTime,
  getSlotKeys,
  isValidSlotInput,
  isWithinWorkingHours,
} from "../../helpers/slots.js";
dotenv.config();

const getRazorpay = () =>
  new Razorpay({
    key_id: process.env.KEY,
    key_secret: process.env.SECRET,
  });

// Returns the doctor when the slot can be booked, otherwise the reason
async function checkSlot({ doctorId, date, startTime }) {
  if (!mongoose.isValidObjectId(doctorId) || !isValidSlotInput(date, startTime)) {
    return { status: 400, message: "Please select a valid date and time" };
  }

  const doctor = await DoctorModel.findById(doctorId);
  if (!doctor || doctor.isApproved !== "approved" || doctor.isBlocked) {
    return { status: 404, message: "Doctor not found" };
  }

  if (!isWithinWorkingHours(doctor, date, startTime)) {
    return { status: 409, message: "No available slots" };
  }

  const booked = await BookingModel.exists({
    slotKeys: { $in: getSlotKeys(doctorId, date, startTime) },
  });
  if (booked) {
    return { status: 409, message: "No available slots" };
  }

  return { doctor };
}

export const createOrder = async (req, res) => {
  try {
    const { doctorId, date, startTime } = req.body;
    const { doctor, status, message } = await checkSlot(req.body);

    if (!doctor) {
      return res.status(status).json({ message });
    }

    if (!(doctor.ticketPrice > 0)) {
      return res
        .status(400)
        .json({ message: "This doctor has not set a ticket price yet" });
    }

    // The price comes from the database and the booking details are kept in the
    // order itself, so the browser can't change them after paying
    const order = await getRazorpay().orders.create({
      amount: Math.round(doctor.ticketPrice * 100),
      currency: "INR",
      receipt: `booking_${Date.now()}`,
      notes: { doctorId, date, startTime, userId: req.userId },
    });

    res.json(order);
  } catch (err) {
    console.error("Error creating order:", err);
    res.status(500).json({ message: "Could not start the payment" });
  }
};

export const verifyPayment = async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } =
      req.body;

    const digest = crypto
      .createHmac("sha256", process.env.SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (digest !== razorpay_signature) {
      return res.status(400).json({ message: "Transaction is not legit!" });
    }

    const razorpay = getRazorpay();
    const order = await razorpay.orders.fetch(razorpay_order_id);
    const { doctorId, date, startTime, userId } = order.notes;

    if (userId !== req.userId) {
      return res.status(403).json({ message: "You're not authorized" });
    }

    const success = {
      msg: "success",
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
    };

    // One payment gives one booking, however often this is called
    if (await BookingModel.exists({ razorpay_order_id })) {
      return res.json(success);
    }

    try {
      await BookingModel.create({
        user: userId,
        doctor: doctorId,
        ticketPrice: order.amount / 100,
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        timeSlots: [{ startTime, endTime: getEndTime(startTime) }],
        appointmentDate: getAppointmentDate(date, startTime),
        slotKeys: getSlotKeys(doctorId, date, startTime),
      });
    } catch (error) {
      if (error.code !== 11000) throw error;

      // The same payment arrived twice at the same moment
      if (await BookingModel.exists({ razorpay_order_id })) {
        return res.json(success);
      }

      return await refundTakenSlot(razorpay, razorpay_payment_id, res);
    }

    res.json(success);
  } catch (error) {
    console.error("Error verifying payment:", error);
    res
      .status(500)
      .json({ success: false, message: "Error verifying payment" });
  }
};

// Someone else booked the slot while this patient was paying
async function refundTakenSlot(razorpay, paymentId, res) {
  try {
    await razorpay.payments.refund(paymentId, {});
    return res.status(409).json({
      message:
        "This slot was just booked by someone else. Your payment is being refunded",
    });
  } catch (error) {
    console.error("REFUND FAILED for payment", paymentId, error);
    return res.status(409).json({
      message: `This slot was just booked by someone else. Please contact us for a refund. Payment id: ${paymentId}`,
    });
  }
}

export const getAvailableSlot = async (req, res) => {
  try {
    const { doctor, status, message } = await checkSlot(req.body);

    if (doctor) {
      return res.json({ message: "Available slots found" });
    }

    res.status(status === 409 ? 200 : status).json({ message });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error finding available slots" });
  }
};
