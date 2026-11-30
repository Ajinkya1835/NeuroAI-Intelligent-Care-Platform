const mongoose = require('mongoose');
const models = require('./models');

mongoose.set('strictQuery', true);
// Indexes are created explicitly after migrations (see ensureIndexes), so a unique index is never
// built before the migration has removed old duplicates.
mongoose.set('autoIndex', false);

async function connect(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  return mongoose.connection;
}

async function ensureIndexes(log = console) {
  for (const [name, model] of Object.entries(models)) {
    if (!model || typeof model.createIndexes !== 'function') continue;
    try { await model.createIndexes(); } catch (e) { log.warn(`[db] index build failed for ${name}: ${e.message}`); }
  }
}

/** GridFS bucket for uploaded worksheet photos / scans. */
const uploads = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'uploads' });

async function deleteUpload(fileId) {
  if (!fileId) return;
  await uploads().delete(new mongoose.Types.ObjectId(String(fileId)));
}

function saveUpload(buffer, { filename, contentType, metadata }) {
  return new Promise((resolve, reject) => {
    const stream = uploads().openUploadStream(filename, { contentType, metadata });
    stream.on('error', reject);
    stream.on('finish', () => resolve(stream.id));
    stream.end(buffer);
  });
}

module.exports = { mongoose, connect, ensureIndexes, uploads, saveUpload, deleteUpload };
