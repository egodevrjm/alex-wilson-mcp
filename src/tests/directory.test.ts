import assert from "node:assert/strict";
import test from "node:test";

import { DATASETS } from "../lib/catalog";
import { loadDataset } from "../lib/data-store";
import {
  getProperty,
  getStaffMember,
  listProperties,
  listStaff,
  routeAwIssue,
} from "../lib/selectors";

test("AW Holdings directory snapshots have their declared row counts", () => {
  assert.equal(loadDataset("aw_staff").length, DATASETS.aw_staff.rows);
  assert.equal(loadDataset("aw_properties").length, DATASETS.aw_properties.rows);
});

test("staff directory includes all Serena directors and their responsibilities", () => {
  const serena = listStaff({ team: "Serena Management", limit: 100 });
  assert.equal(serena.matched, 20);
  assert.equal(getStaffMember("Adam Reiner").staff[0]?.role, "Head of Communications");
  assert.equal(
    getStaffMember("Priya Chandra").staff[0]?.operating_remit,
    "Non-fashion commercial partnerships including travel, watches, fitness and fragrance",
  );
});

test("property lookup and operational routing stay grounded in the directory", () => {
  const rentals = listProperties({ portfolio: "AWPI rentals" });
  assert.equal(rentals.matched, 3);
  assert.equal(getProperty("Albury House").properties[0]?.property_id, "albury");

  const press = routeAwIssue({ query: "press appearance and external PR" });
  assert.equal(press.staff[0]?.name, "Adam Reiner");
  assert.match(press.routing_rule, /does not invent authority/);
});


test("v45 directory retains 48 household staff, stable IDs and current property facts", () => {
 const staff = loadDataset("aw_staff");
 assert.equal(staff.length, 101);
 assert.equal(new Set(staff.map(p => p.staff_id)).size, 101);
 assert.equal(staff.filter(p => p.team === "Albury House").length, 48);
 assert.ok(staff.some(p => p.name === "Jamie Fletcher"));
 assert.ok(staff.some(p => p.name === "Hannah Webb"));
 const places = loadDataset("aw_properties");
 assert.ok(places.every(p => !p.opening_value.includes("$")));
 assert.match(places.find(p => p.property_id === "cedars")?.summary ?? "", /future staff house/);
 assert.match(places.find(p => p.property_id === "villa-serena")?.summary ?? "", /gifted it in 2021/);
 assert.equal(loadDataset("phoenix_hollow_roster").length, 377);
});
