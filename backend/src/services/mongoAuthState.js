import mongoose from "mongoose";
import { initAuthCreds, BufferJSON, proto } from "baileys";

// Stores each business's WhatsApp (Baileys) login session in MongoDB,
// so a server restart or redeploy on Render does NOT log WhatsApp out.
// One document per key: _id = "<userId>:<key>"

const whatsAppAuthSchema = new mongoose.Schema(
  {
    _id: { type: String },
    user: { type: String, index: true },
    data: { type: String },
  },
  { timestamps: true, versionKey: false },
);

const WhatsAppAuth =
  mongoose.models.WhatsAppAuth ||
  mongoose.model("WhatsAppAuth", whatsAppAuthSchema);

const docId = (userId, key) => `${userId}:${key}`;
const serialize = (value) => JSON.stringify(value, BufferJSON.replacer);
const deserialize = (raw) => JSON.parse(raw, BufferJSON.reviver);

export const useMongoAuthState = async (userId) => {
  userId = userId.toString();

  const credsDoc = await WhatsAppAuth.findById(docId(userId, "creds")).lean();
  const creds = credsDoc ? deserialize(credsDoc.data) : initAuthCreds();

  const keys = {
    get: async (type, ids) => {
      const data = {};
      if (!ids?.length) return data;

      const docs = await WhatsAppAuth.find({
        _id: { $in: ids.map((id) => docId(userId, `${type}-${id}`)) },
      }).lean();
      const byId = new Map(docs.map((d) => [d._id, d.data]));

      for (const id of ids) {
        const raw = byId.get(docId(userId, `${type}-${id}`));
        if (!raw) continue;
        let value = deserialize(raw);
        if (type === "app-state-sync-key" && value) {
          value = proto.Message.AppStateSyncKeyData.fromObject(value);
        }
        data[id] = value;
      }
      return data;
    },

    set: async (data) => {
      const ops = [];
      for (const type in data) {
        for (const id in data[type]) {
          const value = data[type][id];
          const _id = docId(userId, `${type}-${id}`);
          ops.push(
            value
              ? {
                  updateOne: {
                    filter: { _id },
                    update: { $set: { user: userId, data: serialize(value) } },
                    upsert: true,
                  },
                }
              : { deleteOne: { filter: { _id } } },
          );
        }
      }
      if (ops.length) await WhatsAppAuth.bulkWrite(ops, { ordered: false });
    },
  };

  const saveCreds = async () => {
    await WhatsAppAuth.updateOne(
      { _id: docId(userId, "creds") },
      { $set: { user: userId, data: serialize(creds) } },
      { upsert: true },
    );
  };

  return { state: { creds, keys }, saveCreds };
};

// Wipes a business's saved WhatsApp session (used on logout/disconnect)
export const clearMongoAuthState = async (userId) => {
  await WhatsAppAuth.deleteMany({ user: userId.toString() });
};


// True only if this business actually scanned the QR (a real, logged-in session)
export const hasLinkedSession = async (userId) => {
  const doc = await WhatsAppAuth.findById(docId(userId.toString(), "creds")).lean();
  if (!doc) return false;
  try {
    return !!deserialize(doc.data)?.me?.id;
  } catch {
    return false;
  }
};
