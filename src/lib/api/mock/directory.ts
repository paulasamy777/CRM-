import type { AdminApi } from "../http";
import type { FamilyDetail, FamilyRow, SchoolDetail, SchoolInput, SchoolRow } from "../schemas/directory";
import { toBookingRow } from "./bookings";
import { addAudit, checkVersion, db, newId, seatsBooked, takesSeat, type FamilyRecord, type SchoolRecord } from "./db";
import { invalid, listRows, mustFind, respond } from "./runtime";
import { currentMockStaff } from "./session";

const canEdit = () => currentMockStaff().permissions.includes("directory.manage");
/** Records without a version of their own start at 1. */
const versions = new Map<string, number>();
const versionOf = (id: string) => versions.get(id) ?? 1;
const bump = (id: string) => versions.set(id, versionOf(id) + 1);

const tripsOf = (schoolId: string) => db().trips.filter((trip) => trip.visibility.school?.id === schoolId);

const toSchoolRow = ({ id, name, code, coordinators }: SchoolRecord): SchoolRow => ({
  id,
  name,
  code,
  coordinatorName: coordinators[0]?.name ?? null,
  trips: tripsOf(id).length,
  students: db().bookings.filter((booking) => booking.traveller.schoolId === id && takesSeat(booking)).length,
});

const toSchool = ({ id, name, code, coordinators }: SchoolRecord): SchoolDetail => ({
  id,
  version: versionOf(id),
  name,
  code,
  coordinators,
  trips: tripsOf(id)
    .map((trip) => ({ id: trip.id, name: trip.basics.name, startDate: trip.basics.startDate, endDate: trip.basics.endDate, status: trip.status, seats: trip.visibility.seats, seatsBooked: seatsBooked(trip.id), privateLink: trip.status === "published" ? trip.visibility.privateLink : null }))
    .toSorted((a, b) => b.startDate.localeCompare(a.startDate)),
  canEdit: canEdit(),
});

function checkSchool(input: SchoolInput, id?: string) {
  const others = db().schools.filter((school) => school.id !== id);
  if (others.some((school) => school.name.toLowerCase() === input.name.toLowerCase())) throw invalid(`${input.name} is already in the list.`);
  if (others.some((school) => school.code === input.code)) throw invalid(`Another school uses the code ${input.code}.`);
}

const bookingsOf = (familyId: string) => db().bookings.filter((booking) => booking.familyId === familyId);
const outstandingOf = (familyId: string) => bookingsOf(familyId).filter(takesSeat).reduce((sum, booking) => sum + toBookingRow(booking).outstanding, 0);

const toFamilyRow = ({ id, name, email, phone, createdAt }: FamilyRecord): FamilyRow => ({
  id,
  name,
  email,
  phone,
  createdAt,
  travellers: [...new Set(bookingsOf(id).map((booking) => booking.traveller.name))],
  bookings: bookingsOf(id).length,
  outstanding: outstandingOf(id),
});

function toFamily(family: FamilyRecord): FamilyDetail {
  const bookings = bookingsOf(family.id);
  const ids = new Set(bookings.map((booking) => booking.id));
  // The same child on two trips is one traveller. The newest booking has the latest details.
  const travellers = new Map(bookings.map(({ traveller }) => [`${traveller.name}|${traveller.dateOfBirth}`, traveller]));
  return {
    ...family,
    version: versionOf(family.id),
    paid: db().payments.filter((payment) => ids.has(payment.bookingId)).reduce((sum, payment) => sum + payment.amount, 0),
    outstanding: outstandingOf(family.id),
    travellers: [...travellers.values()].map(({ name, dateOfBirth, gender, nationality, schoolId, grade }) => ({ name, dateOfBirth, gender, nationality, grade, schoolName: db().schools.find((school) => school.id === schoolId)?.name ?? null })),
    canEdit: canEdit(),
  };
}

export const directoryMock: AdminApi["directory"] = {
  schools: (params, signal) =>
    respond(
      () =>
        listRows(db().schools.map(toSchoolRow), params, {
          search: (row) => [row.name, row.code, row.coordinatorName],
          sorts: { name: (row) => row.name, trips: (row) => row.trips, students: (row) => row.students },
          defaultSort: "name",
        }),
      { signal },
    ),
  school: (id, signal) => respond(() => toSchool(mustFind(db().schools, id, "this school")), { signal }),
  createSchool: (input) =>
    respond(
      () => {
        checkSchool(input);
        const id = newId("sch");
        db().schools.push({ id, ...input });
        addAudit({ area: "school", record: { id, label: input.name }, action: "School added" });
        return { id };
      },
      { write: true },
    ),
  saveSchool: (id, { version, ...input }) =>
    respond(
      () => {
        const school = mustFind(db().schools, id, "this school");
        checkVersion({ version: versionOf(id) }, version);
        checkSchool({ ...school, ...input }, id);
        for (const [key, label] of [["name", "Name"], ["code", "School code"]] as const) if (input[key] && input[key] !== school[key]) addAudit({ area: "school", record: { id, label: school.name }, action: label, before: school[key], after: input[key] });
        if (input.coordinators) addAudit({ area: "school", record: { id, label: school.name }, action: "Coordinators", before: school.coordinators.map((person) => person.name).join(", ") || "None", after: input.coordinators.map((person) => person.name).join(", ") || "None" });
        Object.assign(school, input);
        bump(id);
        return toSchool(school);
      },
      { write: true },
    ),
  families: (params, signal) =>
    respond(
      () =>
        listRows(db().families.map(toFamilyRow), params, {
          search: (row) => [row.name, row.email, row.phone, ...row.travellers],
          sorts: { name: (row) => row.name, bookings: (row) => row.bookings, outstanding: (row) => row.outstanding, joined: (row) => row.createdAt },
          defaultSort: "name",
        }),
      { signal },
    ),
  family: (id, signal) => respond(() => toFamily(mustFind(db().families, id, "this family")), { signal }),
  saveFamily: (id, { version, name, phone, reason }) =>
    respond(
      () => {
        const family = mustFind(db().families, id, "this family");
        checkVersion({ version: versionOf(id) }, version);
        for (const [label, before, after] of [["Name", family.name, name], ["Phone", family.phone, phone]]) if (before !== after) addAudit({ area: "family", record: { id, label: name }, action: label, before, after, reason });
        Object.assign(family, { name, phone });
        bump(id);
        return toFamily(family);
      },
      { write: true },
    ),
};
