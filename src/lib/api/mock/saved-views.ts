import type { AdminApi } from "../http";
import type { SavedView } from "../schemas/saved-view";
import { invalid, mustFind, respond } from "./runtime";

let views: SavedView[] = [];
let next = 1;

export const savedViewsMock: AdminApi["savedViews"] = {
  list: (table, signal) => respond(() => views.filter((view) => view.table === table), { signal }),
  create: (input) =>
    respond(
      () => {
        if (views.some((view) => view.table === input.table && view.name.toLowerCase() === input.name.toLowerCase())) {
          throw invalid("You already have a view with this name.", { name: "Choose another name" });
        }
        const view = { ...input, id: `view-${next++}` };
        views = [...views, view];
        return view;
      },
      { write: true },
    ),
  update: (id, input) => respond(() => Object.assign(mustFind(views, id, "this view"), input), { write: true }),
  remove: (id) =>
    respond(
      () => {
        views = views.filter((view) => view.id !== id);
        return undefined;
      },
      { write: true },
    ),
};
