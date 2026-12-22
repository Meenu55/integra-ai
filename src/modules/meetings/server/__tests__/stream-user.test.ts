import assert from "node:assert/strict";
import test from "node:test";

import { withRegularStreamRole } from "../stream-user";

test("regular Stream Video users are provisioned with the user role", () => {
  assert.deepEqual(
    withRegularStreamRole({
      id: "participant-1",
      name: "Participant",
      image: "https://example.com/avatar.png",
    }),
    {
      id: "participant-1",
      name: "Participant",
      image: "https://example.com/avatar.png",
      role: "user",
    }
  );
});

test("regular Stream Chat users are provisioned with the user role", () => {
  assert.deepEqual(
    withRegularStreamRole({ id: "participant-1" }),
    { id: "participant-1", role: "user" }
  );
});

test("caller-supplied roles cannot override the least-privilege role", () => {
  assert.equal(
    withRegularStreamRole({ id: "participant-1", role: "admin" }).role,
    "user"
  );
});
