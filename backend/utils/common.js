const HttpError = require('./httpError');

const fail = (status, message, code) => { throw new HttpError(status, message, code); };
const found = (doc, what = 'Record') => doc || fail(404, `${what} not found.`, 'NOT_FOUND');

async function paginate(Model, filter, { page = 1, limit = 50 } = {}, { sort = { createdAt: -1, _id: -1 }, populate } = {}) {
  let query = Model.find(filter).sort(sort).skip((page - 1) * limit).limit(limit);
  if (populate) query = query.populate(populate);
  const [docs, total] = await Promise.all([query, Model.countDocuments(filter)]);
  return { docs, total, page, pages: Math.ceil(total / limit) };
}
const list = (result, map) => ({ items: result.docs.map(map), total: result.total, page: result.page, pages: result.pages });

// Plain JSON for a document: "id" instead of "_id".
const out = (doc) => {
  if (!doc) return null;
  const { _id, isDemo, legacyId, ...rest } = doc.toObject ? doc.toObject() : doc;
  return { id: String(_id), ...rest, isDemo };
};

module.exports = { fail, found, paginate, list, out };
