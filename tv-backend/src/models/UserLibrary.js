import mongoose from "mongoose";

const EpisodeProgressSchema = new mongoose.Schema(
  {
    season: { type: Number, min: 1, max: 1000, required: true },
    episode: { type: Number, min: 1, max: 1000, required: true },
  },
  { _id: false }
);

const UserLibrarySchema = new mongoose.Schema(
  {
    clerkUserId: { type: String, required: true, unique: true },
    watchlistIds: { type: [String], default: [] },
    progress: {
      type: Map,
      of: { type: Number, min: 0, max: 100 },
      default: () => new Map(),
    },
    episodes: {
      type: Map,
      of: EpisodeProgressSchema,
      default: () => new Map(),
    },
  },
  { timestamps: true, versionKey: false }
);

export default mongoose.models.UserLibrary ||
  mongoose.model("UserLibrary", UserLibrarySchema);
