const { Schema, model } = require('mongoose');

const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
const str = (max, extra = {}) => ({ type: String, trim: true, maxlength: max, ...extra });
const money = (min = 0, extra = {}) => ({
  type: Number,
  min,
  validate: { validator: Number.isInteger, message: '{PATH} must be a whole number of rupees' },
  ...extra,
});

function define(name, fields, indexes = [], options = {}) {
  const schema = new Schema(
    { ...fields, isDemo: { type: Boolean, default: false }, legacyId: String }, // legacyId: set on seeded or imported records
    { timestamps: true, versionKey: false, ...options },
  );
  for (const [keys, opts] of indexes) schema.index(keys, opts);
  return model(name, schema);
}
module.exports = { Schema, define, ref, str, money };
