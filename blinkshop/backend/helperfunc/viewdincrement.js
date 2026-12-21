const mongoose = require("mongoose");
const { productsmodel } = require("../database/collection.js");

// Atomic, in-database increment of `viewd` for the product (and/or color)
// whose _id is `id`. Does not load or re-save the category document.
const viewdIncrementor = (id) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(id)) return Promise.resolve();
    const oid = new mongoose.Types.ObjectId(id);
    return productsmodel
      .updateOne(
        { $or: [{ "productdetails._id": oid }, { "productdetails.colors._id": oid }] },
        { $inc: { "productdetails.$[d].viewd": 1, "productdetails.$[].colors.$[c].viewd": 1 } },
        { arrayFilters: [{ "d._id": oid }, { "c._id": oid }] }
      )
      .catch((err) => console.error("Error incrementing viewd:", err.message));
  } catch (err) {
    console.error("Error incrementing viewd:", err.message);
    return Promise.resolve();
  }
};

module.exports = viewdIncrementor;
