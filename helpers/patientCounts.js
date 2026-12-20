import BookingModel from "../models/BookingSchema.js";

// Adds totalPatients: how many different patients have booked each doctor
export const withPatientCounts = async (doctors) => {
  const counts = await BookingModel.aggregate([
    {
      $match: {
        doctor: { $in: doctors.map((doctor) => doctor._id) },
        status: { $ne: "cancelled" },
      },
    },
    { $group: { _id: { doctor: "$doctor", user: "$user" } } },
    { $group: { _id: "$_id.doctor", total: { $sum: 1 } } },
  ]);
  const totals = new Map(counts.map(({ _id, total }) => [String(_id), total]));

  return doctors.map((doctor) => ({
    ...doctor.toObject(),
    totalPatients: totals.get(String(doctor._id)) || 0,
  }));
};
