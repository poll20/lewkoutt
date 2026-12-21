// Small in-process response cache with in-flight de-duplication.
// Concurrent identical requests share one DB query; results live for ttlMs.
const store = new Map(); // key -> { expires, status, body }
const inflight = new Map(); // key -> Promise
const MAX_ENTRIES = 200;

function memoryCache(ttlMs = 60000) {
  return function (req, res, next) {
    if (req.method !== "GET") return next();
    const key = req.originalUrl;
    const hit = store.get(key);
    if (hit && hit.expires > Date.now()) {
      res.set("X-Cache", "HIT");
      return res.status(hit.status).type("application/json").send(hit.body);
    }

    let pending = inflight.get(key);
    if (pending) {
      return pending.then((r) => {
        if (!r) return next();
        res.set("X-Cache", "COALESCED");
        res.status(r.status).type("application/json").send(r.body);
      });
    }

    let resolve;
    pending = new Promise((r) => (resolve = r));
    inflight.set(key, pending);

    const origSend = res.send.bind(res);
    res.send = (body) => {
      res.send = origSend;
      inflight.delete(key);
      if (res.statusCode === 200 && typeof body === "string") {
        if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value);
        const entry = { expires: Date.now() + ttlMs, status: 200, body };
        store.set(key, entry);
        resolve(entry);
      } else {
        resolve(null);
      }
      return origSend(body);
    };
    res.on("close", () => {
      if (inflight.get(key) === pending) inflight.delete(key);
      resolve(null);
    });
    next();
  };
}

module.exports = memoryCache;
