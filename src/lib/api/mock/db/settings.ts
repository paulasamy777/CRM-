import type { SiteContent } from "../../schemas/content";
import { DEFAULT_ADJUSTMENTS } from "../../../defaults";
import type { Adjustments, EstimateRule } from "../../schemas/settings";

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
  adjustments: DEFAULT_ADJUSTMENTS,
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
export { defaultSettings as seedSettings, defaultTemplates as seedTemplates } from "../../../defaults";
