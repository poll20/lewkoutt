// Run BEFORE deploying idempotent credits.
//   node scripts/check-wallet-duplicates.js          read-only report
//   node scripts/check-wallet-duplicates.js --apply  also create the unique ledger index if safe
//
// 1. Blocking: wallet ledger rows sharing the same (orderId, type). They would make
//    the unique index build fail. Older rows have no orderId and are exempt.
// 2. Informational: possible historical double credits. Old rows carry no orderId, so
//    this groups rows by (userId, type, amount, description) within 10 minutes. Review by hand.
require("dotenv").config();
const mongoose = require("mongoose");
const { wallettrans } = require("../database/collection.js");

(async () => {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 30000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  console.log(hello.setName || hello.msg === "isdbgrid" ? "replica set / mongos: OK" : "WARNING: not a replica set, transactions will not work");

  const blocking = await wallettrans.aggregate([
    { $match: { orderId: { $type: "objectId" } } },
    { $group: { _id: { orderId: "$orderId", type: "$type" }, n: { $sum: 1 }, ids: { $push: "$_id" } } },
    { $match: { n: { $gt: 1 } } },
  ]);
  console.log(`duplicate (orderId,type) groups blocking the index: ${blocking.length}`);
  blocking.slice(0, 50).forEach((g) => console.log(JSON.stringify(g)));

  const suspects = await wallettrans.aggregate([
    { $match: { type: { $in: ["points", "wallet-refund", "wallet-partial-refund"] } } },
    {
      $group: {
        _id: {
          userId: "$userId", type: "$type", amount: "$amount", description: "$description",
          bucket: { $floor: { $divide: [{ $toLong: "$date" }, 600000] } },
        },
        n: { $sum: 1 },
        ids: { $push: "$_id" },
      },
    },
    { $match: { n: { $gt: 1 } } },
    { $limit: 200 },
  ]);
  console.log(`possible historical double credits (same user/type/amount within 10 min): ${suspects.length}`);
  suspects.slice(0, 50).forEach((g) => console.log(JSON.stringify({ ...g._id, n: g.n, ids: g.ids })));

  if (process.argv.includes("--apply")) {
    if (blocking.length) {
      console.error("Not creating the index: fix the duplicates above first.");
      process.exitCode = 1;
    } else {
      await wallettrans.collection.createIndex(
        { orderId: 1, type: 1 },
        { unique: true, name: "uniq_order_type", partialFilterExpression: { orderId: { $type: "objectId" } } }
      );
      console.log("index uniq_order_type is in place");
    }
  }
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
