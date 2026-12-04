# CINEMORA API

## Requirements

- Node.js 20 or newer
- A reachable MongoDB instance
- Clerk authentication keys matching the frontend's Clerk application

## Setup

1. Copy `.env.example` to `.env` and set `MONGODB_URI`, `CLERK_SECRET_KEY`, and `API_ORIGINS`.
2. Install dependencies with `npm install`.
3. Start the API with `npm run dev` for development or `npm start` for production.
4. Set `NEXT_PUBLIC_API_URL=http://localhost:4000` in `frontend/.env.local`.
5. Start the frontend from `frontend/` with `npm run dev`.

The API connects to MongoDB before it starts listening. `/health` reports the
database connection state.

## Library endpoints

All `/api/v1/library` endpoints require a valid Clerk bearer token.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/library` | Read the signed-in user's library |
| `PATCH` | `/api/v1/library/watchlist` | Add or remove `{ "mediaId": "...", "saved": true }` |
| `DELETE` | `/api/v1/library/watchlist` | Clear the user's watchlist |
| `PATCH` | `/api/v1/library/progress/:mediaId` | Save `{ "progress": 0 }` through `{ "progress": 100 }` |
| `PATCH` | `/api/v1/library/episodes/:mediaId` | Save `{ "season": 1, "episode": 1 }` |
| `DELETE` | `/api/v1/library` | Delete the signed-in user's library |

Reads do not create a MongoDB document. The API creates a library document only
when an authenticated user explicitly saves a change; it does not seed media or
demo records.
