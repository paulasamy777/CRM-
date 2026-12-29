import { z } from "zod";
import { photoSchema } from "./trip";

export const FAQ_TABS = ["parents", "schools", "students"] as const;
export type FaqTab = (typeof FAQ_TABS)[number];

export const faqEntrySchema = z.object({ id: z.string(), question: z.string(), answer: z.string() });
export type FaqEntry = z.infer<typeof faqEntrySchema>;
export const filmSchema = z.object({ id: z.string(), title: z.string(), url: z.string(), thumbnail: photoSchema });
export type Film = z.infer<typeof filmSchema>;
export const statSchema = z.object({ id: z.string(), value: z.string(), label: z.string() });
export type HomeStat = z.infer<typeof statSchema>;
export const partnerSchema = z.object({ id: z.string(), name: z.string() });
export type Partner = z.infer<typeof partnerSchema>;

/** What GET /site gives the website (WEB-12, WEB-110, WEB-111). */
export const contentSchema = z.object({
  version: z.number().int(),
  gallery: z.array(photoSchema),
  films: z.array(filmSchema),
  stats: z.array(statSchema),
  partners: z.array(partnerSchema),
  faq: z.object({ parents: z.array(faqEntrySchema), schools: z.array(faqEntrySchema), students: z.array(faqEntrySchema) }),
  contact: z.object({ online: z.boolean(), line: z.string(), whatsapp: z.string().nullable(), phone: z.string().nullable(), email: z.string().nullable(), instagram: z.string().nullable(), tiktok: z.string().nullable() }),
});
export type SiteContent = z.infer<typeof contentSchema>;
export type ContentPatch = Partial<Omit<SiteContent, "version">>;
