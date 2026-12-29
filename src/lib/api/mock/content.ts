import type { AdminApi } from "../http";
import { addAudit, checkVersion, db, newId } from "./db";
import { invalid, respond } from "./runtime";

const NAMES = { gallery: "Gallery", films: "Trip films", stats: "Home numbers", partners: "Partner schools", faq: "FAQ", contact: "Contact" };

export const contentMock: AdminApi["content"] = {
  get: (signal) => respond(() => db().content, { signal }),
  save: ({ version, ...patch }) =>
    respond(
      () => {
        const { content } = db();
        checkVersion(content, version);
        if (patch.films?.some((film) => !film.thumbnail.alt.trim())) throw invalid("Every photo needs a description.");
        for (const key of Object.keys(patch) as (keyof typeof NAMES)[]) addAudit({ area: "content", record: { id: key, label: NAMES[key] }, action: "Changed" });
        return (db().content = { ...content, ...patch, version: version + 1 });
      },
      { write: true },
    ),
  uploadPhoto: (file) => respond(() => ({ id: newId("photo"), url: URL.createObjectURL(file), alt: "" }), { write: true }),
};
