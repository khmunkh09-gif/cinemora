import mongoose from "mongoose";

const CustomMediaSchema = new mongoose.Schema(
  {
    clerkUserId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    type: { type: String, enum: ["Movie", "TV Show"], required: true },
    poster: { type: String, default: "" },
    backdrop: { type: String, default: "" },
    genres: { type: [String], default: [] },
    year: { type: Number, min: 1888, max: 2100 },
    rating: { type: Number, min: 0, max: 10, default: 0 },
    duration: { type: String, default: "" },
    synopsis: { type: String, default: "" },
    tagline: { type: String, default: "" },
    cast: { type: [String], default: [] },
    // TV Show specific fields
    totalSeasons: { type: Number, min: 1, max: 100, default: 1 },
    episodesPerSeason: { type: Number, min: 1, max: 100, default: 8 },
    // Metadata
    isCustom: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false }
);

CustomMediaSchema.index({ clerkUserId: 1, createdAt: -1 });

export default mongoose.models.CustomMedia ||
  mongoose.model("CustomMedia", CustomMediaSchema);
