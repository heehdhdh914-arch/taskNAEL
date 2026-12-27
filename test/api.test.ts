import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { OAuth2Client } from "google-auth-library";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { User } from "../src/models/User";

const live = process.env.TEST_ADMIN_DB === "1";
if (!live) {
  process.env.JWT_SECRET = "test-only";
  process.env.MONGODB_URI = "mongodb://localhost/test";
}
const { createApp } = await import("../src/app");
const { env } = await import("../src/config/env");
test("API", async (t) => {
  if (!live) {
    env.jwtSecret = "test-only";
    env.googleClientId = "test-client";
    env.clientOrigin = "https://example.org/";
  }
  const server = createApp().listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port;
  const request = (path, token = "", body?) =>
    fetch(url + path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        Origin: "https://example.org",
      },
      body: JSON.stringify(body),
    });
  assert.equal((await request("/admin")).status, 401);
  if (live) {
    await mongoose.connect(env.mongoUri);
    t.after(() => mongoose.disconnect());
    const credentials = JSON.parse(readFileSync(".admin-credentials", "utf8"));
    const login = await request("/auth/login", "", credentials);
    assert.equal(login.status, 200);
    const { token, user } = await login.json();
    assert.equal(user.role, "admin");
    assert.equal((await request("/auth/me", token)).status, 200);
    const result = await request("/admin?limit=1", token);
    assert.equal(result.status, 200);
    const { bookings } = await result.json();
    assert.ok(bookings.length <= 1);
    if (bookings.length) {
      assert.ok(bookings[0].startAt && bookings[0].createdAt);
      assert.equal(
        (await request("/admin?date=" + bookings[0].date, token)).status,
        200,
      );
    }
    assert.equal((await request("/admin?date=2026-02-30", token)).status, 400);
    assert.equal(
      (await request("/auth/google", "", { credential: "invalid" })).status,
      401,
    );
    return;
  }
  const id = "123456789012345678901234";
  t.mock.method(
    User,
    "findById",
    async () => new User({ _id: id, role: "user" }),
  );
  const token = jwt.sign({ role: "admin" }, env.jwtSecret, { subject: id });
  t.mock.method(User, "exists", async (criteria) => {
    assert.deepEqual(criteria, { _id: id, role: "admin" });
    return null;
  });
  const forbidden = await request("/admin", token);
  assert.equal(forbidden.status, 403);
  assert.equal(
    forbidden.headers.get("access-control-allow-origin"),
    "https://example.org",
  );
  const google = () =>
    request("/auth/google", "", { credential: "sample", role: "admin" });
  const payload = {
    sub: "subject",
    email: "person@example.org",
    email_verified: false,
  };
  t.mock.method(OAuth2Client.prototype, "verifyIdToken", async (options) => {
    assert.equal(options.audience, "test-client");
    assert.equal(options.idToken, "sample");
    return { getPayload: () => payload };
  });
  assert.equal((await google()).status, 401);
  payload.email_verified = true;
  let account = null;
  t.mock.method(User, "findOne", async (filter) => {
    assert.deepEqual(filter, { googleSub: "subject" });
    return account;
  });
  const create = t.mock.method(User, "create", async (data) => {
    account = new User(data);
    await account.validate();
    return account;
  });
  const first = await (await google()).json();
  assert.equal(first.user.role, "user");
  assert.equal(first.user.googleSub, undefined);
  assert.equal((await (await google()).json()).user.id, first.user.id);
  assert.equal(create.mock.callCount(), 1);
  account = null;
  create.mock.mockImplementation(async () => {
    throw new mongoose.mongo.MongoServerError({ code: 11000 });
  });
  assert.equal((await google()).status, 409);
});
