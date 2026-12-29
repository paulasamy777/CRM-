import type { Adjustments, Settings, Template } from "./api/schemas/settings";

/** What a new system starts with. Staff change it in Settings. */
export const defaultSettings = (): Settings => ({
  version: 1,
  requestEmails: ["requests@example.com", "admin@example.com"],
  payments: { methods: { card: true, instapay: true, cash: true }, holdHours: { card: 24, cash: 48 } },
  reminders: { installmentDays: [7, 1], installmentOverdue: true, documentDays: [14, 7, 1] },
  retentionDays: 30,
  planExtras: [
    { id: "extra-1", name: "Quad bikes", price: 65_000 },
    { id: "extra-2", name: "Stargazing guide", price: 30_000 },
    { id: "extra-3", name: "Boat ride", price: 45_000 },
  ],
});

/** From the approved Estimate rules screen. */
export const DEFAULT_ADJUSTMENTS: Adjustments = { under30: 12, over80: -6, peak: 8, peakMonths: [3, 4], range: 6 };

const field = {
  booker: { key: "booker_name", label: "Who booked", sample: "Hala Mostafa" },
  traveller: { key: "traveller_name", label: "Traveller", sample: "Omar Mostafa" },
  trip: { key: "trip_name", label: "Trip", sample: "Fayoum Desert Escape" },
  dates: { key: "trip_dates", label: "Trip dates", sample: "13 – 15 Mar 2027" },
  code: { key: "booking_code", label: "Booking code", sample: "TP-10452" },
  amount: { key: "amount_due", label: "Amount due", sample: "EGP 4,350" },
  due: { key: "due_date", label: "Due date", sample: "15 Jan 2027" },
  paid: { key: "amount_paid", label: "Amount paid", sample: "EGP 5,800" },
  reason: { key: "reason", label: "Reason", sample: "The photo is blurry" },
  link: { key: "link", label: "Link", sample: "https://tripit.example/b/TP-10452" },
  guardian: { key: "guardian_name", label: "Guardian", sample: "Mostafa Ali" },
  message: { key: "message", label: "What they wrote", sample: "We stop for lunch, back at 6 PM" },
  otp: { key: "code", label: "Code", sample: "482 915" },
};

const request = {
  school: { key: "school_name", label: "School", sample: "Riverside International School" },
  contact: { key: "contact_name", label: "Contact", sample: "Rania Fouad" },
  place: { key: "destination", label: "Destination", sample: "Fayoum" },
  students: { key: "students", label: "Students", sample: "60" },
  price: { key: "price", label: "Price for one student", sample: "EGP 14,500" },
  until: { key: "valid_until", label: "Valid until", sample: "12 Mar 2027" },
  link: field.link,
};

const template = (id: string, name: string, when: string, channel: Template["channel"], subject: string | null, body: string, fields: Template["fields"]): Template => ({ id, version: 1, name, when, channel, subject, body, fields });

/** Every message TripIt sends (MSG-01). Staff change the words in Settings, never the fields. */
export const defaultTemplates = (): Template[] => [
  template("tpl-confirmed", "Booking confirmed", "After the first payment", "email", "{traveller_name} is going to {trip_name}", "Hi {booker_name},\n\n{traveller_name} has a seat on {trip_name}, {trip_dates}. Your booking code is {booking_code}.\n\nSee what is left to do: {link}", [field.booker, field.traveller, field.trip, field.dates, field.code, field.link]),
  template("tpl-receipt", "Receipt", "After every payment", "email", "Receipt for {booking_code}", "Hi {booker_name},\n\nWe received {amount_paid} for {traveller_name} on {trip_name}.\n\nReceipt: {link}", [field.booker, field.traveller, field.trip, field.code, field.paid, field.link]),
  template("tpl-installment", "Installment reminder", "Before an installment is due", "whatsapp", null, "Hi {booker_name}, {amount_due} for {traveller_name} on {trip_name} is due on {due_date}. Pay here: {link}", [field.booker, field.traveller, field.trip, field.amount, field.due, field.link]),
  template("tpl-overdue", "Installment overdue", "Once, after the due date", "whatsapp", null, "Hi {booker_name}, {amount_due} for {trip_name} was due on {due_date}. Please pay here to keep the seat of {traveller_name}: {link}", [field.booker, field.traveller, field.trip, field.amount, field.due, field.link]),
  template("tpl-id", "ID reminder", "Before the ID deadline", "whatsapp", null, "Hi {booker_name}, we still need the ID of {traveller_name} for {trip_name} by {due_date}. Upload it here: {link}", [field.booker, field.traveller, field.trip, field.due, field.link]),
  template("tpl-id-rejected", "ID needs a new photo", "When staff reject an ID", "whatsapp", null, "Hi {booker_name}, we could not accept the ID of {traveller_name}. {reason}. Please send a new photo: {link}", [field.booker, field.traveller, field.trip, field.reason, field.link]),
  template("tpl-guardian-link", "Permission request", "When the family signs and a guardian has to sign too", "whatsapp", null, "Hi {guardian_name}, {booker_name} booked {traveller_name} on {trip_name}, {trip_dates}, and the trip needs your permission. Read it and sign here: {link}", [field.guardian, field.booker, field.traveller, field.trip, field.dates, field.link]),
  template("tpl-guardian", "Guardian code", "When a guardian opens the permission slip", "whatsapp", null, "Your TripIt code is {code}. Use it to sign the permission slip of {traveller_name}.", [field.traveller, field.trip, field.otp]),
  template("tpl-dates", "New trip dates", "When the dates of a booked trip change", "whatsapp", null, "Hi {booker_name}, {trip_name} has new dates: {trip_dates}. The seat of {traveller_name} is still booked.", [field.booker, field.traveller, field.trip, field.dates]),
  template("tpl-request", "New trip request", "When a school sends Plan a Trip", "email", "New trip request from {school_name}", "{contact_name} from {school_name} asks for a trip to {destination} for {students} students.\n\nOpen the request: {link}", [request.school, request.contact, request.place, request.students, request.link]),
  template("tpl-quote", "Quote by email", "When staff send a quote", "email", "Your trip to {destination}", "Hi {contact_name},\n\nHere is the quote of {school_name} for {destination}: {price} for each student, for {students} students. It is valid until {valid_until}.\n\nRead it, approve it or ask for changes: {link}", [request.contact, request.school, request.place, request.price, request.students, request.until, request.link]),
  template("tpl-quote-whatsapp", "Quote on WhatsApp", "When staff send a quote", "whatsapp", null, "Hi {contact_name}, the quote for your trip to {destination} is ready: {price} for each student. Approve it or ask for changes before {valid_until}: {link}", [request.contact, request.school, request.place, request.price, request.students, request.until, request.link]),
  template("tpl-arrived", "Safe arrival", "When the trip manager sends it", "whatsapp", null, "Everyone on {trip_name} arrived safely.", [field.trip, field.dates]),
  template("tpl-leaving", "Leaving now", "When the trip manager sends it", "whatsapp", null, "Everyone on {trip_name} is on the way back.", [field.trip, field.dates]),
  template("tpl-trip-update", "News from the trip", "When the trip manager writes something", "whatsapp", null, "News from {trip_name}: {message}", [field.trip, field.dates, field.message]),
];
