const { Schema, model } = require('mongoose');

const schema = new Schema({ _id: String, seq: { type: Number, default: 0 } }, { versionKey: false });

// Atomic sequence, e.g. Counter.next('booking', 1047) -> 1047, 1048, ...
schema.statics.next = async function next(key, start = 1001, session = null) {
  const doc = await this.findOneAndUpdate({ _id: key }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after', session });
  return start + doc.seq - 1;
};

module.exports = model('Counter', schema);
