import { getAuth } from "@clerk/express";
import CustomMedia from "../models/CustomMedia.js";

function getUserId(request) {
  const { userId } = getAuth(request);
  return userId;
}

function isValidMediaId(value) {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(value);
}

function sanitizeInput(value, maxLength = 5000) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function sanitizeArray(arr, maxItems = 50, maxItemLength = 200) {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item) => typeof item === "string" && item.trim())
    .map((item) => item.trim().slice(0, maxItemLength))
    .slice(0, maxItems);
}

function serializeCustomMedia(doc) {
  if (!doc) return null;
  return {
    id: doc._id.toString(),
    clerkUserId: doc.clerkUserId,
    title: doc.title,
    type: doc.type,
    poster: doc.poster,
    backdrop: doc.backdrop,
    genres: doc.genres,
    year: doc.year,
    rating: doc.rating,
    duration: doc.duration,
    synopsis: doc.synopsis,
    tagline: doc.tagline,
    cast: doc.cast,
    totalSeasons: doc.totalSeasons,
    episodesPerSeason: doc.episodesPerSeason,
    isCustom: doc.isCustom,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function getCustomMedia(request, response) {
  const clerkUserId = getUserId(request);
  const items = await CustomMedia.find({ clerkUserId }).sort({ createdAt: -1 });
  response.json(items.map(serializeCustomMedia));
}

export async function createCustomMedia(request, response) {
  const clerkUserId = getUserId(request);
  const body = request.body ?? {};

  const title = sanitizeInput(body.title, 200);
  const type = body.type;
  if (!title || !["Movie", "TV Show"].includes(type)) {
    return response.status(400).json({
      error: "INVALID_INPUT",
      message: "Title and valid type (Movie or TV Show) are required.",
    });
  }

  const item = await CustomMedia.create({
    clerkUserId,
    title,
    type,
    poster: sanitizeInput(body.poster, 2000),
    backdrop: sanitizeInput(body.backdrop, 2000),
    genres: sanitizeArray(body.genres, 20, 50),
    year: body.year ? Number(body.year) : undefined,
    rating: body.rating ? Number(body.rating) : 0,
    duration: sanitizeInput(body.duration, 100),
    synopsis: sanitizeInput(body.synopsis, 5000),
    tagline: sanitizeInput(body.tagline, 500),
    cast: sanitizeArray(body.cast, 30, 100),
    totalSeasons: body.totalSeasons ? Number(body.totalSeasons) : 1,
    episodesPerSeason: body.episodesPerSeason ? Number(body.episodesPerSeason) : 8,
  });

  response.status(201).json(serializeCustomMedia(item));
}

export async function deleteCustomMedia(request, response) {
  const { mediaId } = request.params;
  if (!isValidMediaId(mediaId)) {
    return response.status(400).json({
      error: "INVALID_ID",
      message: "Invalid media ID format.",
    });
  }

  const clerkUserId = getUserId(request);
  const deleted = await CustomMedia.findOneAndDelete({
    _id: mediaId,
    clerkUserId,
  });

  if (!deleted) {
    return response.status(404).json({
      error: "NOT_FOUND",
      message: "Custom media item not found.",
    });
  }

  response.status(204).end();
}
