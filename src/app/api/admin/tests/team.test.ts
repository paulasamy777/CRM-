import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { httpApi as api } from "@/lib/api/http";
import { db } from "@/server/db";
import { staffInvites, staffUsers, trips } from "@/server/schema";
import { ADMIN, currentCookies, failsWith, signInAs, url, useBrowser, useRealApi } from "./browser";

const sendMail = vi.hoisted(() => vi.fn<(mail: { to: string; text: string }) => Promise<void>>());
vi.mock("@/server/mail", () => ({ sendMail }));

const find = async (id: string) => (await api.team.get()).members.find((item) => item.id === id)!;
const inviteToken = () => /#(.+)$/m.exec(sendMail.mock.lastCall![0].text)![1];

describe.skipIf(!url)("the team", () => {
  useRealApi();
  beforeEach(() => {
    sendMail.mockReset();
  });

  const person = { name: "Test Person", email: "Person@Example.com", roleId: "role-manager", tripIds: ["trp-sokhna-sea-days"] };

  it("invites someone, who sets a password once and signs in", async () => {
    const added = await api.team.invite(person);
    expect(added).toMatchObject({ status: "invited", email: "person@example.com", trips: [{ name: "Sokhna Sea Days" }] });
    expect((await find("usr-salma")).trips.map((trip) => trip.name)).not.toContain("Sokhna Sea Days");
    const token = inviteToken();
    await api.session.setPassword({ token, password: "my-new-password" });
    await expect(api.session.setPassword({ token, password: "another-password" })).rejects.toEqual(failsWith(422));
    await signInAs("person@example.com", "my-new-password");
    expect((await api.session.me()).user.name).toBe("Test Person");
  });
  it("replaces the old link when the invitation is sent again", async () => {
    const { id } = await api.team.invite(person);
    const old = inviteToken();
    await api.team.resendInvite(id);
    await expect(api.session.setPassword({ token: old, password: "my-new-password" })).rejects.toEqual(failsWith(422));
    await api.session.setPassword({ token: inviteToken(), password: "my-new-password" });
    await expect(api.team.resendInvite(id)).rejects.toEqual(failsWith(422, "This person already has an account."));
  });
  it("refuses an old link", async () => {
    await api.team.invite(person);
    await db().update(staffInvites).set({ expiresAt: sql`now() - interval '1 minute'` });
    await expect(api.session.setPassword({ token: inviteToken(), password: "my-new-password" })).rejects.toEqual(failsWith(422));
  });
  it("saves nothing when the email fails, or when the person is already there", async () => {
    sendMail.mockRejectedValueOnce(new Error("no mail"));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(api.team.invite(person)).rejects.toEqual(failsWith(500));
    log.mockRestore();
    await expect(api.team.invite({ ...person, email: "STAFF@example.com" })).rejects.toEqual(failsWith(422));
    expect((await api.team.get()).members).toHaveLength(6);
    expect((await find("usr-salma")).trips.map((trip) => trip.name)).toContain("Sokhna Sea Days");
    expect((await api.audit.list({ q: "Test Person" })).rowCount).toBe(0);
  });
  it("takes access away at once, and gives it back", async () => {
    const staff = await signInAs("staff@example.com");
    await signInAs(ADMIN);
    const admin = currentCookies();
    const off = await api.team.setActive("usr-karim", { version: 1, active: false });
    expect(off.status).toBe("inactive");
    useBrowser(staff);
    await expect(api.session.me()).rejects.toEqual(failsWith(401));
    await expect(signInAs("staff@example.com")).rejects.toEqual(failsWith(422));
    useBrowser(admin);
    expect((await api.team.setActive("usr-karim", { version: off.version, active: true })).status).toBe("active");
  });
  it("refuses an old version", async () => {
    const save = () => api.team.save("usr-karim", { version: 1, name: "Karim F", roleId: "role-staff", tripIds: [] });
    await save();
    await expect(save()).rejects.toEqual(failsWith(409));
  });
  it("never loses its last Admin", async () => {
    await expect(api.team.setActive("usr-mariam", { version: 1, active: false })).rejects.toEqual(failsWith(422));
    await expect(api.team.save("usr-mariam", { version: 1, name: "Mariam Adel", roleId: "role-staff", tripIds: [] })).rejects.toEqual(failsWith(422, "You cannot take away your own Admin role."));
  });
  it("never loses its last Admin when two of them act at the same moment", async () => {
    await db().update(staffUsers).set({ roleId: "role-admin" }).where(eq(staffUsers.id, "usr-karim"));
    const mariam = currentCookies();
    const karim = await signInAs("staff@example.com");
    useBrowser(mariam);
    const first = api.team.setActive("usr-karim", { version: 1, active: false });
    useBrowser(karim);
    const second = api.team.setActive("usr-mariam", { version: 1, active: false });
    const results = await Promise.allSettled([first, second]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  });
  it("lets nobody give, or get, more than they have", async () => {
    const lead = await api.roles.create({ name: "Team lead", scope: "all", permissions: ["team.manage", "today.view"] });
    await api.team.save("usr-karim", { version: 1, name: "Karim Fouad", roleId: lead.id, tripIds: [] });
    await signInAs("staff@example.com");
    const karim = await find("usr-karim");
    await expect(api.team.save("usr-karim", { version: karim.version, name: karim.name, roleId: "role-admin", tripIds: [] })).rejects.toEqual(failsWith(403));
    await expect(api.team.invite({ ...person, roleId: "role-admin" })).rejects.toEqual(failsWith(403));
    await expect(api.team.setActive("usr-mariam", { version: 1, active: false })).rejects.toEqual(failsWith(403));
    expect((await api.team.invite({ ...person, roleId: lead.id, tripIds: [] })).role.name).toBe("Team lead");
  });
  it("gives nobody a role of the website", async () => {
    await expect(api.team.invite({ ...person, roleId: "role-family" })).rejects.toEqual(failsWith(404));
  });

  it("offers only trips that have not ended", async () => {
    await db().update(trips).set({ endDate: "2020-01-02", startDate: "2020-01-01" }).where(eq(trips.id, "trp-sokhna-sea-days"));
    const names = (await api.team.get()).trips.map((trip) => trip.name);
    expect(names).toContain("Fayoum Desert Escape");
    expect(names).not.toContain("Sokhna Sea Days");
  });
});
