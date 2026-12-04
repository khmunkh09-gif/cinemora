const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"
).replace(/\/$/, "");

async function request(path, getToken, options = {}) {
  const token = await getToken();
  if (!token) {
    throw new Error("Clerk did not provide an authentication token.");
  }

  const response = await fetch(`${API_BASE_URL}/api/v1${path}`, {
    ...options,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });

  if (response.status === 204) return null;

  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;

  if (!response.ok) {
    console.error(`[API Error] ${path} - Status: ${response.status}`, payload);
    throw new Error(
      payload?.message || `Request failed (${response.status}).`
    );
  }

  return payload;
}

export async function requestLibrary(path, getToken, options = {}) {
  return request(`/library${path}`, getToken, options);
}

// Custom Media API
export async function getCustomMedia(getToken) {
  return request("/custom-media", getToken);
}

export async function createCustomMedia(getToken, data) {
  return request("/custom-media", getToken, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function deleteCustomMedia(getToken, mediaId) {
  return request(`/custom-media/${encodeURIComponent(mediaId)}`, getToken, {
    method: "DELETE",
  });
}