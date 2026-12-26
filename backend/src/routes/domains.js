import express from "express";
import { protect } from "../middleware/auth.js";
import {
  lookupDomain,
  getMyDomain,
  connectDomain,
  checkDomain,
  removeDomain,
} from "../controllers/domainController.js";

const r = express.Router();

// Public: the storefront asks which store owns the domain it's on
r.get("/lookup", lookupDomain);

// Store owner
r.use(protect);
r.get("/", getMyDomain);
r.post("/", connectDomain);
r.post("/verify", checkDomain);
r.delete("/", removeDomain);

export default r;