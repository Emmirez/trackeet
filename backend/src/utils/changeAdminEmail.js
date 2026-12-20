import "dotenv/config";
import mongoose from "mongoose";
import User from "../models/User.js";

const NEW_EMAIL = "hello@gettrackeet.com";

const run = async () => {
  await mongoose.connect(process.env.MONGO_URI);

  const admin = await User.findOne({ role: "superadmin" });
  if (!admin) {
    console.log("❌ No superadmin found");
    process.exit(1);
  }

  const taken = await User.findOne({ email: NEW_EMAIL, _id: { $ne: admin._id } });
  if (taken) {
    console.log(`❌ ${NEW_EMAIL} is already used by another account`);
    process.exit(1);
  }

  const oldEmail = admin.email;
  admin.email = NEW_EMAIL;
  await admin.save();

  console.log(`✅ Admin email changed: ${oldEmail} → ${NEW_EMAIL}`);
  console.log("   Password is unchanged");
  process.exit(0);
};

run().catch((err) => {
  console.error("❌ Failed:", err.message);
  process.exit(1);
});