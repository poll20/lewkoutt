// Idempotent credit jobs: points, refund/cashback, membership expiry.
//
// Every credit follows the same steps:
//   1. CLAIM   atomically move the order from its source status to a
//              "...-processing" status (findOneAndUpdate). Only one worker wins.
//   2. COMMIT  in ONE MongoDB transaction: insert the ledger row(s), $inc the
//              user's wallet, and set the order's final status (token checked).
//   3. A unique (orderId, type) index on the ledger is the last line of defence:
//      even if two workers somehow reach step 2, the second insert fails.
//
// A transaction either applies everything or nothing, so an order left in a
// "...-processing" status after a crash has had NO credit applied. The sweeper
// (releaseStaleClaims) puts such orders back so they are retried.
//
// Requires a replica set (or mongos); the jobs refuse to run otherwise.

const crypto = require("crypto");
const mongoose = require("mongoose");
const S = require("../utils/orderStatus");

const STALE_CLAIM_MS = 10 * 60 * 1000;
const POINTS_DELAY_MS = 24 * 65 * 60 * 1000; // unchanged from the old job
const MAX_PER_RUN = 500;
const LEDGER_INDEX = "uniq_order_type";

// Test-only fault injection. Never set in production code.
const hooks = {};

class ClaimLostError extends Error {}

const models = () => require("../database/collection.js");
const log = (...a) => console.log("[credits]", ...a);
const logErr = (...a) => console.error("[credits]", ...a);

// ---- environment checks (fail closed) -------------------------------------

async function checkEnvironment() {
  const db = mongoose.connection.db;
  const hello = await db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== "isdbgrid") {
    return "MongoDB is not a replica set: transactions unavailable";
  }
  const { wallettrans } = models();
  const idx = await wallettrans.collection.indexes().catch(() => []);
  const ok = idx.some((i) => i.name === LEDGER_INDEX && i.unique);
  if (!ok) return `unique ledger index ${LEDGER_INDEX} is missing (run scripts/check-wallet-duplicates.js --apply)`;
  return null;
}

let envProblemLogged = null;
async function assertReady() {
  let problem;
  try {
    problem = await checkEnvironment();
  } catch (e) {
    problem = `environment check failed: ${e.message}`;
  }
  if (problem) {
    if (envProblemLogged !== problem) logErr("credit jobs disabled:", problem);
    envProblemLogged = problem;
    return false;
  }
  envProblemLogged = null;
  return true;
}

// ---- job definitions ------------------------------------------------------

const pointsJob = {
  kind: "points",
  from: S.DELIVERED,
  processing: S.POINTS_PROCESSING,
  done: S.POINTS_DONE,
  candidates({ now }) {
    const { orderr } = models();
    return orderr
      .find({ status: S.DELIVERED, deliveredAt: { $lte: new Date(now - POINTS_DELAY_MS) } })
      .sort({ _id: 1 })
      .lean()
      .cursor();
  },
  plan(order) {
    const total = (order.products || []).reduce((sum, p) => sum + (p.totalAmount || 0), 0);
    if (total <= 0) {
      logErr(`order ${order._id} has invalid totalAmount:`, total);
      return null;
    }
    const points = Math.floor(total * 0.1);
    return {
      userId: order.userId,
      entries: [
        {
          type: "points",
          amount: points,
          valueInRupees: points * 0.25,
          description: `Earned from purchase of ₹${total}`,
          inc: { "wallet.points": points },
        },
      ],
      orderInc: {},
    };
  },
};

const refundJob = {
  kind: "refund",
  from: S.REFUND_APPROVED,
  processing: S.REFUND_PROCESSING,
  done: S.REFUND_DONE,
  candidates() {
    const { orderr } = models();
    return orderr.find({ status: S.REFUND_APPROVED }).sort({ _id: 1 }).lean().cursor();
  },
  // async: needs the return record to know where the refund goes
  async plan(order) {
    const { returnmodel } = models();
    const ret = await returnmodel
      .findOne({ orderid: order._id, selectedOption: { $in: ["Lewkout Wallet", "Back to Source"] } })
      .lean();
    if (!ret) return null;

    const total = (order.products || []).reduce((sum, p) => sum + (p.totalAmount || 0), 0);
    if (total <= 0) {
      logErr(`order ${order._id} has invalid totalAmount:`, total);
      return null;
    }

    if (ret.selectedOption === "Lewkout Wallet") {
      return {
        userId: order.userId,
        entries: [
          {
            type: "wallet-refund",
            amount: total,
            valueInRupees: total,
            description: `Refund (Lewkout Wallet): ₹${total}`,
            inc: { "wallet.cashback": total },
          },
        ],
        orderInc: {},
      };
    }

    // Back to Source: wallet part credited here, payment-gateway part goes via the gateway
    const totalOrderAmount = order.totalOrderAmount || total;
    const walletRatio = totalOrderAmount > 0 ? (order.walletUsed || 0) / totalOrderAmount : 0;
    const pgRatio = totalOrderAmount > 0 ? (order.pgUsed || 0) / totalOrderAmount : 0;
    const refundToWallet = Number((total * walletRatio).toFixed(2));
    const refundToPG = Number((total * pgRatio).toFixed(2));
    const entries =
      refundToWallet > 0
        ? [
            {
              type: "wallet-partial-refund",
              amount: refundToWallet,
              valueInRupees: refundToWallet,
              description: `Partial refund (Back to Source - Wallet): ₹${refundToWallet}`,
              inc: { "wallet.cashback": refundToWallet },
            },
          ]
        : [];
    return { userId: order.userId, entries, orderInc: { refundToWallet, refundToPG } };
  },
};

// ---- claim / commit / release --------------------------------------------

async function claim(job, orderId, token) {
  const { orderr } = models();
  return orderr
    .findOneAndUpdate(
      { _id: orderId, status: job.from },
      {
        $set: {
          status: job.processing,
          creditClaim: { kind: job.kind, token, prevStatus: job.from, at: new Date() },
        },
      },
      { new: true }
    )
    .lean();
}

// Put a claimed order back. Safe to call at any time: it only acts on the claim
// with this token, and a committed credit has already removed the claim.
async function release(job, orderId, token) {
  const { orderr } = models();
  const restored = await orderr.updateOne(
    { _id: orderId, "creditClaim.token": token, status: job.processing },
    { $set: { status: job.from }, $unset: { creditClaim: "" } }
  );
  if (restored.modifiedCount === 1) return "restored";
  // Status was changed by someone else (e.g. the PhonePe refund webhook) while claimed.
  const cleared = await orderr.updateOne(
    { _id: orderId, "creditClaim.token": token },
    { $unset: { creditClaim: "" } }
  );
  if (cleared.modifiedCount === 1) {
    logErr(`order ${orderId}: claim dropped but status was changed meanwhile; NOT credited, check manually`);
    return "cleared";
  }
  return "gone";
}

async function commit(job, claimed, plan, token) {
  const { orderr, userr, wallettrans } = models();
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(
      async () => {
        const inc = {};
        for (const e of plan.entries) {
          await wallettrans.create(
            [
              {
                userId: plan.userId,
                orderId: claimed._id,
                type: e.type,
                amount: e.amount,
                valueInRupees: e.valueInRupees,
                description: e.description,
                date: new Date(),
              },
            ],
            { session }
          );
          for (const [k, v] of Object.entries(e.inc)) inc[k] = (inc[k] || 0) + v;
          if (hooks.afterLedgerInsert) await hooks.afterLedgerInsert();
        }
        if (Object.keys(inc).length) {
          const r = await userr.updateOne({ _id: plan.userId }, { $inc: inc }, { session });
          if (r.matchedCount !== 1) throw new Error(`user ${plan.userId} not found`);
        }
        if (hooks.beforeFinalize) await hooks.beforeFinalize();
        const update = { $set: { status: job.done }, $unset: { creditClaim: "" } };
        if (Object.keys(plan.orderInc).length) update.$inc = plan.orderInc;
        const r = await orderr.updateOne({ _id: claimed._id, "creditClaim.token": token }, update, { session });
        if (r.matchedCount !== 1) throw new ClaimLostError(`claim on order ${claimed._id} was lost`);
      },
      { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, maxCommitTimeMS: 30000 }
    );
  } finally {
    await session.endSession();
  }
}

// The ledger already has this credit: finish the order without crediting again.
async function finalizeAlreadyCredited(job, claimed, plan, token) {
  const { orderr, wallettrans } = models();
  for (const e of plan.entries) {
    const exists = await wallettrans.exists({ orderId: claimed._id, type: e.type });
    if (!exists) return false;
  }
  await orderr.updateOne(
    { _id: claimed._id, "creditClaim.token": token },
    { $set: { status: job.done }, $unset: { creditClaim: "" } }
  );
  return true;
}

async function processOne(job, candidate, token, summary) {
  // Cheap pre-check so unusable orders are not claimed.
  if (!(await job.plan(candidate))) return void summary.skipped++;

  const claimed = await claim(job, candidate._id, token);
  if (!claimed) return void summary.lostClaim++; // another worker has it

  try {
    const plan = await job.plan(claimed);
    if (!plan) {
      await release(job, claimed._id, token);
      return void summary.skipped++;
    }
    if (hooks.afterClaim) await hooks.afterClaim(claimed);
    try {
      await commit(job, claimed, plan, token);
      summary.credited++;
    } catch (e) {
      if (e && e.code === 11000 && (await finalizeAlreadyCredited(job, claimed, plan, token))) {
        logErr(`order ${claimed._id}: duplicate ${job.kind} credit prevented by ledger index`);
        summary.alreadyCredited++;
      } else {
        throw e;
      }
    }
  } catch (e) {
    logErr(`order ${claimed._id}: ${job.kind} credit failed, will retry:`, e.message);
    summary.failed++;
    // The transaction is atomic, so nothing was applied; hand the order back.
    // (If a commit actually succeeded, the claim is already gone and this is a no-op.)
    await release(job, claimed._id, token).catch((er) => logErr("release failed:", er.message));
  }
}

async function runJob(job, { now = Date.now(), maxPerRun = MAX_PER_RUN } = {}) {
  const summary = { credited: 0, alreadyCredited: 0, skipped: 0, lostClaim: 0, failed: 0 };
  if (!(await assertReady())) return { ...summary, disabled: true };
  await releaseStaleClaims({ now });

  const token = crypto.randomUUID();
  let handled = 0;
  const cursor = await job.candidates({ now });
  for await (const candidate of cursor) {
    if (handled++ >= maxPerRun) break;
    await processOne(job, candidate, token, summary);
  }
  if (summary.credited || summary.failed || summary.alreadyCredited) log(job.kind, summary);
  return summary;
}

// Orders whose claim is older than the stale window belong to a worker that
// died (or is hopelessly slow). Its transaction cannot have committed, because
// a commit removes the claim, so the order is handed back for retry. If the
// slow worker later tries to commit, its token no longer matches and the
// transaction aborts.
async function releaseStaleClaims({ now = Date.now(), staleMs = STALE_CLAIM_MS } = {}) {
  const { orderr } = models();
  const cutoff = new Date(now - staleMs);
  const jobs = { points: pointsJob, refund: refundJob };
  const stale = await orderr
    .find({ "creditClaim.at": { $lte: cutoff } }, { creditClaim: 1 })
    .limit(1000)
    .lean();
  let released = 0;
  for (const o of stale) {
    const job = jobs[o.creditClaim.kind];
    if (!job) continue;
    const r = await release(job, o._id, o.creditClaim.token);
    if (r !== "gone") released++;
    if (r === "restored") log(`released stale ${job.kind} claim on order ${o._id}`);
  }
  return released;
}

// ---- membership expiry ----------------------------------------------------
// Not a credit, but it had the same shape of bug: load users, mutate, save().
// One conditional update is atomic per user and cannot overwrite a renewal that
// lands in between, because the filter is evaluated by the database on write.
async function expireMemberships({ now = Date.now() } = {}) {
  const { userr } = models();
  const r = await userr.updateMany(
    { "member.isMember": true, "member.expiresAt": { $lte: new Date(now) } },
    { $set: { "member.isMember": false, "member.memberType": "" } }
  );
  if (r.modifiedCount) log(`memberships expired: ${r.modifiedCount}`);
  return r.modifiedCount;
}

module.exports = {
  runPointsJob: (opts) => runJob(pointsJob, opts),
  runRefundJob: (opts) => runJob(refundJob, opts),
  releaseStaleClaims,
  expireMemberships,
  hooks,
  STALE_CLAIM_MS,
  POINTS_DELAY_MS,
  ClaimLostError,
};
