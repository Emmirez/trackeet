import jwt from "jsonwebtoken";

// remember = true → long login (30 days); false → 1 day
export const generateToken = (id, remember = true) =>
  jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: remember ? process.env.JWT_EXPIRES_IN || "30d" : "1d",
  });