const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");

const { userr, orderr, wallettrans, returnmodel } = require("../database/collection.js");
const credits = require("../server/credits");

let rs;
const oid = () => new mongoose.Types.ObjectId();
const HOURS = 3600 * 1000;

before(async () => {
  rs = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(rs.getUri(), { dbName: "t" });
  await Promise.all([userr.init(), orderr.init(), wallettrans.init(), returnmodel.init()]);
});
after(async () => {
  await mongoose.disconnect();
  await rs.stop();
});
beforeEach(async () => {
  for (const m of [userr, orderr, wallettrans, returnmodel]) await m.collection.deleteMany({});
  for (const k of Object.keys(credits.hooks)) delete credits.hooks[k];
});

// raw inserts: skip unrelated required fields on the big schemas
async function seedUser(extra = {}) {
  const _id = oid();
  await userr.collection.insertOne({ _id, uid: String(_id), wallet: { cashback: 0, points: 0 }, ...extra });
  return _id;
}
async function seedRefundOrder(userId, { total = 500, option = "Lewkout Wallet", ...extra } = {}) {
  const _id = oid();
  await orderr.collection.insertOne({
    _id, userId, status: "Refund Approved", products: [{ totalAmount: total }], ...extra,
  });
  await returnmodel.collection.insertOne({ _id: oid(), orderid: _id, selectedOption: option });
  return _id;
}
async function seedDeliveredOrder(userId, { total = 1000, hoursAgo = 30 } = {}) {
  const _id = oid();
  await orderr.collection.insertOne({
    _id, userId, status: "delivered", products: [{ totalAmount: total }],
    deliveredAt: new Date(Date.now() - hoursAgo * HOURS),
  });
  return _id;
}
const user = (id) => userr.collection.findOne({ _id: id });
const order = (id) => orderr.collection.findOne({ _id: id });
const ledger = (filter = {}) => wallettrans.collection.find(filter).toArray();

test("refund to wallet credits once: ledger row, wallet, final status in one go", async () => {
  const u = await seedUser();
  const o = await seedRefundOrder(u, { total: 500 });

  const r1 = await credits.runRefundJob();
  const r2 = await credits.runRefundJob();

  assert.equal(r1.credited, 1);
  assert.equal(r2.credited, 0);
  assert.equal((await user(u)).wallet.cashback, 500);
  const rows = await ledger({ orderId: o });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].type, "wallet-refund");
  const ord = await order(o);
  assert.equal(ord.status, "cashback-processed");
  assert.equal(ord.creditClaim, undefined);
});

test("two overlapping runs never credit the same order twice", async () => {
  const u = await seedUser();
  const ids = [];
  for (let i = 0; i < 25; i++) ids.push(await seedRefundOrder(u, { total: 100 }));

  const results = await Promise.all([
    credits.runRefundJob(), credits.runRefundJob(), credits.runRefundJob(),
  ]);

  assert.equal(results.reduce((n, r) => n + r.credited, 0), 25);
  assert.equal((await user(u)).wallet.cashback, 2500);
  assert.equal((await ledger()).length, 25);
  for (const id of ids) assert.equal((await ledger({ orderId: id })).length, 1);
  for (const id of ids) assert.equal((await order(id)).status, "cashback-processed");
});

test("overlapping points runs credit once", async () => {
  const u = await seedUser();
  for (let i = 0; i < 10; i++) await seedDeliveredOrder(u, { total: 1000 });
  await Promise.all([credits.runPointsJob(), credits.runPointsJob()]);
  assert.equal((await user(u)).wallet.points, 1000); // 10 orders x 100 points
  assert.equal((await ledger({ type: "points" })).length, 10);
});

test("crash inside the transaction (after ledger insert) rolls everything back, retry credits once", async () => {
  const u = await seedUser();
  const o = await seedRefundOrder(u, { total: 300 });

  credits.hooks.afterLedgerInsert = () => { throw new Error("simulated crash"); };
  const r1 = await credits.runRefundJob();
  assert.equal(r1.failed, 1);
  assert.equal((await ledger()).length, 0, "ledger insert must be rolled back");
  assert.equal((await user(u)).wallet.cashback, 0);
  assert.equal((await order(o)).status, "Refund Approved", "claim handed back");

  delete credits.hooks.afterLedgerInsert;
  await credits.runRefundJob();
  await credits.runRefundJob();
  assert.equal((await ledger()).length, 1);
  assert.equal((await user(u)).wallet.cashback, 300);
});

test("crash after wallet $inc, before final status: rolled back too", async () => {
  const u = await seedUser();
  await seedRefundOrder(u, { total: 300 });
  credits.hooks.beforeFinalize = () => { throw new Error("simulated crash"); };
  await credits.runRefundJob();
  assert.equal((await user(u)).wallet.cashback, 0);
  assert.equal((await ledger()).length, 0);
});

test("process killed after claim: order stuck in processing is recovered by the sweeper, credited once", async () => {
  const u = await seedUser();
  const o = await seedRefundOrder(u, { total: 200 });
  // exact state a killed worker leaves behind
  await orderr.collection.updateOne({ _id: o }, {
    $set: {
      status: "refund-processing",
      creditClaim: { kind: "refund", token: "dead-worker", prevStatus: "Refund Approved", at: new Date(Date.now() - 11 * 60 * 1000) },
    },
  });

  // not picked up while claimed
  assert.equal(await credits.releaseStaleClaims({ staleMs: 60 * 60 * 1000 }), 0);
  assert.equal((await order(o)).status, "refund-processing");

  const r = await credits.runRefundJob(); // sweeper runs first, then credits
  assert.equal(r.credited, 1);
  assert.equal((await user(u)).wallet.cashback, 200);
  assert.equal((await order(o)).status, "cashback-processed");
});

test("slow worker whose claim was swept cannot double credit", async () => {
  const u = await seedUser();
  const o = await seedRefundOrder(u, { total: 400 });

  let resumeA;
  const paused = new Promise((r) => (resumeA = r));
  let first = true;
  credits.hooks.afterClaim = async () => { if (first) { first = false; await paused; } };

  const workerA = credits.runRefundJob();           // claims, then stalls
  await new Promise((r) => setTimeout(r, 300));
  assert.equal((await order(o)).status, "refund-processing");

  await credits.releaseStaleClaims({ staleMs: 0 }); // sweeper decides A is dead
  const workerB = await credits.runRefundJob();     // B claims and commits
  assert.equal(workerB.credited, 1);

  resumeA();
  const a = await workerA;                           // A wakes up and tries to commit
  assert.equal(a.credited, 0);

  assert.equal((await ledger()).length, 1);
  assert.equal((await user(u)).wallet.cashback, 400);
  assert.equal((await order(o)).status, "cashback-processed");
});

test("ledger already has the credit: order is finished without crediting again", async () => {
  const u = await seedUser({ wallet: { cashback: 100, points: 0 } });
  const o = await seedRefundOrder(u, { total: 100 });
  await wallettrans.collection.insertOne({
    userId: u, orderId: o, type: "wallet-refund", amount: 100, valueInRupees: 100, description: "x", date: new Date(),
  });
  const r = await credits.runRefundJob();
  assert.equal(r.alreadyCredited, 1);
  assert.equal((await user(u)).wallet.cashback, 100);
  assert.equal((await order(o)).status, "cashback-processed");
});

test("unique (orderId,type) index: same order+type rejected, legacy rows without orderId allowed", async () => {
  const base = { userId: oid(), amount: 1, valueInRupees: 1, description: "d", date: new Date() };
  const o = oid();
  await wallettrans.collection.insertOne({ ...base, orderId: o, type: "points" });
  await assert.rejects(wallettrans.collection.insertOne({ ...base, orderId: o, type: "points" }), { code: 11000 });
  await wallettrans.collection.insertOne({ ...base, orderId: o, type: "wallet-refund" }); // different type
  await wallettrans.collection.insertOne({ ...base, type: "points" });
  await wallettrans.collection.insertOne({ ...base, type: "points" }); // legacy duplicates are fine
});

test("points: only orders older than the delay, amount = 10% floor, claim then Delivered", async () => {
  const u = await seedUser();
  const old = await seedDeliveredOrder(u, { total: 1234, hoursAgo: 30 });
  const fresh = await seedDeliveredOrder(u, { total: 1000, hoursAgo: 1 });
  const zero = await seedDeliveredOrder(u, { total: 0, hoursAgo: 30 });

  await credits.runPointsJob();
  assert.equal((await user(u)).wallet.points, 123);
  assert.equal((await order(old)).status, "Delivered");
  assert.equal((await order(fresh)).status, "delivered");
  assert.equal((await order(zero)).status, "delivered");
  const rows = await ledger({ orderId: old });
  assert.equal(rows[0].valueInRupees, 123 * 0.25);
});

test("back to source: wallet share credited, refundToWallet/PG tracked on the order", async () => {
  const u = await seedUser();
  const o = await seedRefundOrder(u, {
    total: 1000, option: "Back to Source", totalOrderAmount: 1000, walletUsed: 250, pgUsed: 750,
  });
  await credits.runRefundJob();
  await credits.runRefundJob();
  assert.equal((await user(u)).wallet.cashback, 250);
  const ord = await order(o);
  assert.equal(ord.refundToWallet, 250);
  assert.equal(ord.refundToPG, 750);
  assert.equal(ord.status, "cashback-processed");
  assert.equal((await ledger({ orderId: o, type: "wallet-partial-refund" })).length, 1);
});

test("order with no wallet part still finishes (no ledger row), once", async () => {
  const u = await seedUser();
  const o = await seedRefundOrder(u, { total: 500, option: "Back to Source", totalOrderAmount: 500, walletUsed: 0, pgUsed: 500 });
  await credits.runRefundJob();
  await credits.runRefundJob();
  assert.equal((await ledger()).length, 0);
  const ord = await order(o);
  assert.equal(ord.status, "cashback-processed");
  assert.equal(ord.refundToPG, 500);
});

test("status changed by another writer while claimed does not block the credit", async () => {
  const u = await seedUser();
  const o = await seedRefundOrder(u, { total: 100 });
  credits.hooks.afterClaim = async () => {
    await orderr.collection.updateOne({ _id: o }, { $set: { status: "Refund Completed" } }); // e.g. PhonePe webhook
  };
  const r = await credits.runRefundJob();
  assert.equal(r.credited, 1);
  assert.equal((await user(u)).wallet.cashback, 100);
});

test("membership expiry only touches expired members and is repeatable", async () => {
  const past = new Date(Date.now() - HOURS), future = new Date(Date.now() + HOURS);
  const a = await seedUser({ member: { isMember: true, memberType: "gold", expiresAt: past } });
  const b = await seedUser({ member: { isMember: true, memberType: "gold", expiresAt: future } });
  assert.equal(await credits.expireMemberships(), 1);
  assert.equal(await credits.expireMemberships(), 0);
  assert.equal((await user(a)).member.isMember, false);
  assert.equal((await user(a)).member.memberType, "");
  assert.equal((await user(b)).member.isMember, true);
});
