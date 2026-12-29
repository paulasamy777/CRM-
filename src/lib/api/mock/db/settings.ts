import type { SiteContent } from "../../schemas/content";
import type { Adjustments, EstimateRule, Settings, Template } from "../../schemas/settings";

export const seedSettings = (): Settings => ({
  version: 1,
  requestEmails: ["requests@example.com", "admin@example.com"],
  payments: { methods: { card: true, instapay: true, cash: true }, holdHours: { card: 24, cash: 48 } },
  reminders: { installmentDays: [7, 1], installmentOverdue: true, documentDays: [14, 7, 1] },
  retentionDays: 30,
});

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
  otp: { key: "code", label: "Code", sample: "482 915" },
};

const template = (id: string, name: string, when: string, channel: Template["channel"], subject: string | null, body: string, fields: Template["fields"]): Template => ({ id, version: 1, name, when, channel, subject, body, fields });

export const seedTemplates = (): Template[] => [
  template("tpl-confirmed", "Booking confirmed", "After the first payment", "email", "{traveller_name} is going to {trip_name}", "Hi {booker_name},\n\n{traveller_name} has a seat on {trip_name}, {trip_dates}. Your booking code is {booking_code}.\n\nSee what is left to do: {link}", [field.booker, field.traveller, field.trip, field.dates, field.code, field.link]),
  template("tpl-receipt", "Receipt", "After every payment", "email", "Receipt for {booking_code}", "Hi {booker_name},\n\nWe received {amount_paid} for {traveller_name} on {trip_name}.\n\nReceipt: {link}", [field.booker, field.traveller, field.trip, field.code, field.paid, field.link]),
  template("tpl-installment", "Installment reminder", "Before an installment is due", "whatsapp", null, "Hi {booker_name}, {amount_due} for {traveller_name} on {trip_name} is due on {due_date}. Pay here: {link}", [field.booker, field.traveller, field.trip, field.amount, field.due, field.link]),
  template("tpl-overdue", "Installment overdue", "Once, after the due date", "whatsapp", null, "Hi {booker_name}, {amount_due} for {trip_name} was due on {due_date}. Please pay here to keep the seat of {traveller_name}: {link}", [field.booker, field.traveller, field.trip, field.amount, field.due, field.link]),
  template("tpl-id", "ID reminder", "Before the ID deadline", "whatsapp", null, "Hi {booker_name}, we still need the ID of {traveller_name} for {trip_name} by {due_date}. Upload it here: {link}", [field.booker, field.traveller, field.trip, field.due, field.link]),
  template("tpl-id-rejected", "ID needs a new photo", "When staff reject an ID", "whatsapp", null, "Hi {booker_name}, we could not accept the ID of {traveller_name}. {reason}. Please send a new photo: {link}", [field.booker, field.traveller, field.trip, field.reason, field.link]),
  template("tpl-guardian", "Guardian code", "When a guardian opens the permission slip", "whatsapp", null, "Your TripIt code is {code}. Use it to sign the permission slip of {traveller_name}.", [field.traveller, field.trip, field.otp]),
  template("tpl-arrived", "Safe arrival", "When the trip manager sends it", "whatsapp", null, "Everyone on {trip_name} arrived safely.", [field.trip, field.dates]),
];

const rule = (number: number, destination: string, days: number, minSize: number | null, maxSize: number | null, pounds: number, status: EstimateRule["status"] = "active"): EstimateRule => ({ id: `rul-${number}`, version: 1, destination, days, minSize, maxSize, price: pounds * 100, status });

export const seedEstimates = (): { version: number; rules: EstimateRule[]; adjustments: Adjustments } => ({
  version: 1,
  rules: [
    rule(1, "Fayoum", 3, 41, 80, 13_900),
    rule(2, "Fayoum", 1, null, null, 2_400),
    rule(3, "Ain Sokhna", 2, null, null, 7_800),
    rule(4, "Siwa", 4, 20, 40, 20_500),
    rule(5, "Galala", 1, null, null, 1_950, "paused"),
  ],
  adjustments: { under30: 12, over80: -6, peak: 8, peakMonths: [3, 4], range: 6 },
});

const photo = (id: string, file: string, alt: string) => ({ id, url: `/images/mock/${file}.webp`, alt });

export const seedContent = (): SiteContent => ({
  version: 1,
  gallery: [
    photo("gal-1", "gallery-1", "A group of students on a balcony above the sea"),
    photo("gal-2", "gallery-2", "Students on an inflatable ride towed across the sea at Ain Sokhna"),
    photo("gal-3", "gallery-3", "Two students on a jet ski"),
  ],
  films: [
    { id: "film-1", title: "Yacht day, Ain Sokhna", url: "https://www.instagram.com/tripit.eg", thumbnail: photo("film-1-photo", "film-1", "A student jumping off a yacht into the sea") },
    { id: "film-2", title: "4x4 run, Ras Sudr", url: "https://www.instagram.com/tripit.eg", thumbnail: photo("film-2-photo", "film-2", "Students waving from 4x4s on the dunes") },
    { id: "film-3", title: "Banana boat, Ain Sokhna", url: "https://www.instagram.com/tripit.eg", thumbnail: photo("film-3-photo", "film-3", "Students on a banana boat out at sea") },
  ],
  stats: [
    { id: "stat-1", value: "5", label: "years on the road" },
    { id: "stat-2", value: "62", label: "trips run" },
    { id: "stat-3", value: "4,800", label: "students travelled" },
    { id: "stat-4", value: "38", label: "partner schools" },
  ],
  partners: ["Riverside International School", "Nile Language School", "Futures Academy", "Oasis Language School"].map((name, index) => ({ id: `par-${index + 1}`, name })),
  faq: {
    parents: [
      { id: "faq-p1", question: "Can I pay in installments?", answer: "Yes. Pay a deposit and then installments. Every due date is shown before you pay." },
      { id: "faq-p2", question: "Who supervises the students?", answer: "Every trip has trained trip managers and the school's own coordinators." },
      { id: "faq-p3", question: "Is the price on the site the full price?", answer: "Yes. The price you see has fees included. Optional add-ons are shown separately before you pay." },
    ],
    schools: [
      { id: "faq-s1", question: "How do we request a private trip?", answer: "Use Plan a Trip. A planner replies with a quote you can approve online." },
      { id: "faq-s2", question: "How do parents book a school-only trip?", answer: "We give you a school code and a link. Only families with the code see your school's trip." },
    ],
    students: [
      { id: "faq-t1", question: "Can I room with a friend?", answer: "On trips that offer it, you can pick one friend after booking. The match must be mutual." },
      { id: "faq-t2", question: "What should I bring?", answer: "Your National ID or passport, and the packing list posted in the trip's updates." },
    ],
  },
  contact: { online: true, line: "Planners online Sunday to Thursday, 10 AM to 8 PM.", whatsapp: "+201000000000", phone: "+201000000000", email: "hello@tripit.example", instagram: "https://www.instagram.com/tripit.eg", tiktok: "https://www.tiktok.com/@tripit.eg" },
});
