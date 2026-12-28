import type { AdminApi } from "../http";
import { bookingsMock } from "./bookings";
import { savedViewsMock } from "./saved-views";
import { searchMock } from "./search";
import { sessionMock } from "./session";

/** In-memory data. It starts fresh on every page reload. Names and numbers are invented (ENG-15). */
export const mockApi: AdminApi = {
  session: sessionMock,
  bookings: bookingsMock,
  savedViews: savedViewsMock,
  search: searchMock,
};
