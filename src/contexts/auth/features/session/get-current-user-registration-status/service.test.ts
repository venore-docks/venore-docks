import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
const getUserSessionSnapshot = vi.fn();

vi.mock("../get-current-user/store", () => ({
  getSession: (...args: unknown[]) => getSession(...args),
}));

vi.mock("../../../user-session-cache", () => ({
  getUserSessionSnapshot: (...args: unknown[]) => getUserSessionSnapshot(...args),
}));

describe("getCurrentUserRegistrationStatusService", () => {
  beforeEach(() => {
    getSession.mockReset();
    getUserSessionSnapshot.mockReset();
  });

  it("returns null when there is no active session", async () => {
    getSession.mockResolvedValue(null);

    const { getCurrentUserRegistrationStatusService } = await import("./service");
    const result = await getCurrentUserRegistrationStatusService();

    expect(result).toEqual({ success: true, data: null });
    expect(getUserSessionSnapshot).not.toHaveBeenCalled();
  });

  it("returns the status of the session user", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    getUserSessionSnapshot.mockResolvedValue({ status: "pending", sessionVersion: 0, name: null, avatarMediaId: null });

    const { getCurrentUserRegistrationStatusService } = await import("./service");
    const result = await getCurrentUserRegistrationStatusService();

    expect(getUserSessionSnapshot).toHaveBeenCalledWith("user-1");
    expect(result).toEqual({ success: true, data: "pending" });
  });
});
