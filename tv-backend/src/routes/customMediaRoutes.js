import { Router } from "express";
import {
  createCustomMedia,
  deleteCustomMedia,
  getCustomMedia,
} from "../controllers/customMediaController.js";

const router = Router();

router.get("/", getCustomMedia);
router.post("/", createCustomMedia);
router.delete("/:mediaId", deleteCustomMedia);

export default router;
