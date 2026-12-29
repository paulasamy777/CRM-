import type { AdminApi } from "../http";
import { bookingsMock } from "./bookings";
import { cancellationsMock } from "./cancellations";
import { auditMock, rolesMock, teamMock } from "./admin";
import { contentMock } from "./content";
import { reportsMock } from "./reports";
import { settingsMock } from "./settings";
import { directoryMock } from "./directory";
import { documentsMock } from "./documents";
import { exportsMock } from "./exports";
import { fieldMock } from "./field";
import { overviewMock } from "./overview";
import { remindersMock } from "./reminders";
import { paymentsMock } from "./payments";
import { requestsMock } from "./requests";
import { savedViewsMock } from "./saved-views";
import { searchMock } from "./search";
import { sessionMock } from "./session";
import { logisticsMock } from "./logistics";
import { tripsMock } from "./trips";

/** In-memory data. It starts fresh on every page reload. Names and numbers are invented (ENG-15). */
export const mockApi: AdminApi = {
  session: sessionMock,
  exports: exportsMock,
  bookings: bookingsMock,
  documents: documentsMock,
  overview: overviewMock,
  requests: requestsMock,
  cancellations: cancellationsMock,
  trips: tripsMock,
  directory: directoryMock,
  settings: settingsMock,
  reports: reportsMock,
  team: teamMock,
  roles: rolesMock,
  audit: auditMock,
  content: contentMock,
  logistics: logisticsMock,
  field: fieldMock,
  payments: paymentsMock,
  reminders: remindersMock,
  savedViews: savedViewsMock,
  search: searchMock,
};
