import moment from "moment";

export const APPOINTMENT_MINUTES = 30;

// Clinic hours and bookings are in Indian time; the server runs in UTC
const IST_OFFSET = "+05:30";

const toMinutes = (time) => moment.duration(time).asMinutes();
const toTime = (minutes) => moment.utc(minutes * 60000).format("HH:mm");

export const isValidSlotInput = (date, startTime) =>
  typeof date === "string" &&
  typeof startTime === "string" &&
  moment.utc(date, "YYYY-MM-DD", true).isValid() &&
  moment.utc(startTime, "HH:mm", true).isValid();

export const getEndTime = (startTime) =>
  toTime(toMinutes(startTime) + APPOINTMENT_MINUTES);

export const getAppointmentDate = (date, startTime) =>
  `${date}T${startTime}:00${IST_OFFSET}`;

// One key per minute of the appointment. The unique index on these keys makes
// the database refuse overlapping bookings, even when they arrive together
export const getSlotKeys = (doctorId, date, startTime) =>
  Array.from(
    { length: APPOINTMENT_MINUTES },
    (_, i) => `${doctorId}|${date}|${toTime(toMinutes(startTime) + i)}`
  );

// Is the whole appointment in the future and inside the doctor's working hours?
export const isWithinWorkingHours = (doctor, date, startTime) => {
  if (new Date(getAppointmentDate(date, startTime)) <= new Date()) return false;

  const weekday = moment.utc(date, "YYYY-MM-DD").format("dddd").toLowerCase();
  const start = toMinutes(startTime);

  return doctor.timeSlots.some(
    (slot) =>
      slot.day.toLowerCase() === weekday &&
      toMinutes(slot.startTime) <= start &&
      start + APPOINTMENT_MINUTES <= toMinutes(slot.endTime)
  );
};
