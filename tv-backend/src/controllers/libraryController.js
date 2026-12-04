import { getAuth } from "@clerk/express";
import UserLibrary from "../models/UserLibrary.js";

const EMPTY_LIBRARY = {
  exists: false,
  watchlistIds: [],
  progressMap: {},
  episodeMap: {},
};

function getUserId(request) {
  const { userId } = getAuth(request);
  return userId;
}

function toPlainMap(value) {
  if (!value) return {};
  if (value instanceof Map) return Object.fromEntries(value.entries());
  return value;
}

function serializeLibrary(document) {
  if (!document) return EMPTY_LIBRARY;

  return {
    exists: true,
    watchlistIds: document.watchlistIds,
    progressMap: toPlainMap(document.progress),
    episodeMap: toPlainMap(document.episodes),
    updatedAt: document.updatedAt,
  };
}

function isMediaId(value) {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(value);
}

async function updateWithUpsert(clerkUserId, update) {
  try {
    return await UserLibrary.findOneAndUpdate(
      { clerkUserId },
      update,
      {
        new: true,
        runValidators: true,
        setDefaultsOnInsert: true,
        upsert: true,
      }
    );
  } catch (error) {
    if (error?.code !== 11000) throw error;

    return UserLibrary.findOneAndUpdate({ clerkUserId }, update, {
      new: true,
      runValidators: true,
    });
  }
}

export async function getLibrary(request, response) {
  const library = await UserLibrary.findOne({ clerkUserId: getUserId(request) });
  response.json(serializeLibrary(library));
}

export async function updateWatchlist(request, response) {
  const { mediaId, saved } = request.body ?? {};
  if (!isMediaId(mediaId) || typeof saved !== "boolean") {
    return response.status(400).json({
      error: "INVALID_WATCHLIST_UPDATE",
      message: "Provide a valid mediaId and boolean saved value.",
    });
  }

  const clerkUserId = getUserId(request);
  const library =
    saved
      ? await updateWithUpsert(clerkUserId, {
          $addToSet: { watchlistIds: mediaId },
          $setOnInsert: { clerkUserId },
        })
      : await UserLibrary.findOneAndUpdate(
          { clerkUserId },
          { $pull: { watchlistIds: mediaId } },
          { new: true, runValidators: true }
        );

  response.json(serializeLibrary(library));
}

export async function clearWatchlist(request, response) {
  const library = await UserLibrary.findOneAndUpdate(
    { clerkUserId: getUserId(request) },
    { $set: { watchlistIds: [] } },
    { new: true, runValidators: true }
  );
  response.json(serializeLibrary(library));
}

export async function updateProgress(request, response) {
  const { mediaId } = request.params;
  const progress = request.body?.progress;
  if (
    !isMediaId(mediaId) ||
    typeof progress !== "number" ||
    !Number.isFinite(progress) ||
    progress < 0 ||
    progress > 100
  ) {
    return response.status(400).json({
      error: "INVALID_PROGRESS",
      message: "Provide a valid mediaId and progress from 0 to 100.",
    });
  }

  const clerkUserId = getUserId(request);
  const library = await updateWithUpsert(clerkUserId, {
    $set: { [`progress.${mediaId}`]: progress },
    $setOnInsert: { clerkUserId },
  });
  response.json(serializeLibrary(library));
}

export async function updateEpisode(request, response) {
  const { mediaId } = request.params;
  const { season, episode } = request.body ?? {};
  if (
    !isMediaId(mediaId) ||
    !Number.isSafeInteger(season) ||
    season < 1 ||
    season > 1000 ||
    !Number.isSafeInteger(episode) ||
    episode < 1 ||
    episode > 1000
  ) {
    return response.status(400).json({
      error: "INVALID_EPISODE",
      message: "Provide a valid mediaId and positive integer season and episode.",
    });
  }

  const clerkUserId = getUserId(request);
  const library = await updateWithUpsert(clerkUserId, {
    $set: { [`episodes.${mediaId}`]: { season, episode } },
    $setOnInsert: { clerkUserId },
  });
  response.json(serializeLibrary(library));
}

export async function deleteLibrary(request, response) {
  await UserLibrary.deleteOne({ clerkUserId: getUserId(request) });
  response.status(204).end();
}
