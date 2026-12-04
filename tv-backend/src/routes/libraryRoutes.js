import { Router } from "express";
import {
  clearWatchlist,
  deleteLibrary,
  getLibrary,
  updateEpisode,
  updateProgress,
  updateWatchlist,
} from "../controllers/libraryController.js";

const router = Router();

router.get("/", getLibrary);
router.delete("/", deleteLibrary);
router.patch("/watchlist", updateWatchlist);
router.delete("/watchlist", clearWatchlist);
router.patch("/progress/:mediaId", updateProgress);
router.patch("/episodes/:mediaId", updateEpisode);

export default router;
