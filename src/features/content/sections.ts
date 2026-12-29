export const CONTENT_SECTIONS = [
  { key: "gallery", label: "Gallery" },
  { key: "films", label: "Trip films" },
  { key: "stats", label: "Home numbers" },
  { key: "partners", label: "Partner schools" },
  { key: "faq", label: "FAQ" },
  { key: "contact", label: "Contact" },
] as const;
export type ContentSection = (typeof CONTENT_SECTIONS)[number]["key"];
