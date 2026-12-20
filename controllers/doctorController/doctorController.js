import DoctorModel from "../../models/DoctorSchema.js";
import BookingModel from "../../models/BookingSchema.js";
import mongoose from "mongoose";
import Service from "../../models/ServiceSchema.js";
import { pickFields } from "../../helpers/pickFields.js";
import { withPatientCounts } from "../../helpers/patientCounts.js";

// Fields a doctor may change on their own profile (never role, isApproved, ...)
const EDITABLE_DOCTOR_FIELDS = [
  "name",
  "email",
  "phone",
  "photo",
  "ticketPrice",
  "specialization",
  "bio",
  "about",
  "qualifications",
  "experiences",
  "timeSlots",
];

export const updateDoctor = async (req, res) => {
  const doctorId = req.params.id;

  if (doctorId !== req.userId) {
    return res
      .status(403)
      .json({ message: "You can only update your own profile" });
  }

  try {
    const updatedDoctorData = pickFields(req.body, EDITABLE_DOCTOR_FIELDS);

    const updatedDoctor = await DoctorModel.findByIdAndUpdate(
      doctorId,
      { $set: updatedDoctorData },
      { new: true }
    ).select("-password");

    if (!updatedDoctor) {
      return res.status(404).json({ message: "Doctor not found" });
    }

    res
      .status(200)
      .json({ message: "Doctor updated successfully", doctor: updatedDoctor });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error updating doctor", error: error.message });
  }
};

export async function deleteDoctor(req, res) {
  const id = req.params.id;
  try {
    await DoctorModel.findByIdAndDelete(id);

    res.status(200).send({ success: true, msg: "Record deleted...!" });
  } catch (error) {
    res.status(500).send({ msg: "failed to delete...!" });
  }
}

export async function getSingleDoctor(req, res) {
  const id = req.params.id;
  try {
    const doctor = await DoctorModel.findById(id)
      .populate("reviews")
      .select("-password");

    res
      .status(200)
      .send({ success: true, msg: "doctor Found...!", data: doctor });
  } catch (error) {
    res.status(404).send({ msg: "no doctor found...!" });
  }
}

export async function getAllDoctor(req, res) {
  try {
    const { query } = req.query;
    let doctors;

    if (query) {
      doctors = await DoctorModel.find({
        isApproved: "approved",
        $or: [
          { name: { $regex: query, $options: "i" } },
          { specialization: { $regex: query, $options: "i" } },
        ],
      }).select("-password");
    } else {
      doctors = await DoctorModel.find({ isApproved: "approved" }).select(
        "-password"
      );
    }

    if (doctors && doctors.length > 0) {
      res
        .status(200)
        .send({
          success: true,
          msg: "Doctors Found...!",
          data: await withPatientCounts(doctors),
        });
    } else {
      res.status(404).send({ success: false, msg: "No doctors found...!" });
    }
  } catch (error) {
    console.error("Error fetching doctors:", error);
    res
      .status(500)
      .send({ success: false, msg: "Failed to fetch doctors...!" });
  }
}

export const getDoctorProfile = async (req, res) => {
  const doctorId = req.userId;
  try {
    const doctor = await DoctorModel.findById(doctorId);

    if (!doctor) {
      return res
        .status(404)
        .json({ success: false, message: "doctor not found" });
    }

    const { password, ...rest } = doctor._doc;
    const appointments = await BookingModel.find({ doctor: doctorId });
    res.status(200).json({
      success: true,
      message: "Profile info is getting",
      data: { ...rest, appointments },
    });
  } catch (err) {
    return res
      .status(500)
      .json({ success: false, message: "Something went wrong can't get" });
  }
};

export const getUserAppointments = async (req, res) => {
  try {
    const doctorId = req.params.doctorId;

    let convertedDoctorId;
    try {
      convertedDoctorId = mongoose.Types.ObjectId.createFromHexString(doctorId);
    } catch (error) {
      return res.status(400).json({ message: "Invalid doctorId" });
    }

    const pipeline = [
      {
        $match: {
          doctor: convertedDoctorId,
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "user",
          foreignField: "_id",
          // Only what the dashboard shows, never the password hash
          pipeline: [{ $project: { name: 1, gender: 1, photo: 1 } }],
          as: "userDetails",
        },
      },
      { $project: { slotKeys: 0, razorpay_signature: 0 } },
    ];

    const bookings = await BookingModel.aggregate(pipeline);

    if (!bookings || bookings.length === 0) {
      return res
        .status(404)
        .json({ message: "No appointments found for this doctor" });
    }

    res.status(200).json(bookings);
  } catch (error) {
    console.error("Error fetching appointments:", error);
    res
      .status(500)
      .json({ message: "Failed to fetch appointments", error: error.message });
  }
};

export const getServiceNames = async (req, res) => {
  try {
    const services = await Service.find();
    res.status(200).json(services);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const getDoctorsByService = async (req, res) => {
  try {
    const { serviceId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(serviceId)) {
      return res.status(400).json({ message: "Invalid Service ID" });
    }

    const doctors = await DoctorModel.find({
      specialization: serviceId,
      isApproved: "approved",
    }).select("-password");

    if (!doctors || doctors.length === 0) {
      return res
        .status(404)
        .json({ message: "No doctors found for this service" });
    }

    res.status(200).json({ doctors: await withPatientCounts(doctors) });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error fetching doctors", error: error.message });
  }
};
