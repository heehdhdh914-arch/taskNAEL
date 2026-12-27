import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import mongoose from "mongoose";
import { OAuth2Client } from "google-auth-library";
import { User } from "../src/models/User";
import { Booking } from "../src/models/Booking";

const uri = process.env.LOCAL_TEST_URI;
test("account lifecycle on a local replica set", { skip: !uri }, async (t) => {
  assert.ok(uri?.startsWith("mongodb://127.0.0.1:"));
  process.env.MONGODB_URI = uri;
  process.env.JWT_SECRET = "test-only";
  process.env.GOOGLE_CLIENT_ID = "test";
  const { createApp } = await import("../src/app");
  await mongoose.connect(uri, {
    dbName: "test_" + new mongoose.Types.ObjectId(),
  });
  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await Promise.all([User.init(), Booking.init()]);
  const server = createApp().listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port;
  let token = "";
  async function api(path, status, body?, method = body ? "POST" : "GET") {
    const result = await fetch(url + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
    });
    const text = await result.text();
    assert.equal(result.status, status, path + " " + text);
    if (result.headers.get("content-type")?.includes("json"))
      return JSON.parse(text);
  }
  const email = "sam@example.org",
    password = "test-account-123",
    newPassword = "test-password-456";
  await api("/auth/register", 201, { email, password, name: "Sam" });
  token = (await api("/auth/login", 200, { email, password })).token;
  await api(
    "/auth/me",
    400,
    { avatarUrl: "http://unsafe.example.org" },
    "PATCH",
  );
  const edited = await api(
    "/auth/me",
    200,
    { name: "Sam Test", avatarUrl: "https://example.org/a.jpg", role: "admin" },
    "PATCH",
  );
  assert.equal(edited.user.role, "user");
  assert.equal(edited.user.name, "Sam Test");
  await api("/auth/change-password", 403, {
    currentPassword: "wrong",
    newPassword,
  });
  await api("/auth/change-password", 204, {
    currentPassword: password,
    newPassword,
  });
  await api("/auth/me", 401);
  await api("/auth/login", 401, { email, password });
  const login = async () => {
    token = (await api("/auth/login", 200, { email, password: newPassword }))
      .token;
  };
  await login();
  await api("/auth/logout-all", 204, {});
  await api("/auth/me", 401);
  await login();
  const { booking } = await api("/bookings", 201, {
    date: "2099-12-30",
    hour: 10,
  });
  assert.equal((await api("/bookings/me?status=upcoming", 200)).total, 1);
  await api("/auth/me", 409, { currentPassword: newPassword }, "DELETE");
  await api("/bookings/" + booking.id, 200, undefined, "DELETE");
  await api("/auth/me", 204, { currentPassword: newPassword }, "DELETE");
  await api("/auth/me", 401);
  let sub = "google";
  t.mock.method(OAuth2Client.prototype, "verifyIdToken", async () => ({
    getPayload: () => ({
      email,
      email_verified: true,
      sub,
      iat: Math.floor(Date.now() / 1000),
    }),
  }));
  token = (await api("/auth/google", 200, { credential: "test" })).token;
  sub = "other";
  await api("/auth/me", 403, { credential: "test" }, "DELETE");
  sub = "google";
  await api("/auth/me", 204, { credential: "test" }, "DELETE");
});
