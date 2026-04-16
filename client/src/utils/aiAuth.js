// Lightweight auth token for the AI endpoints (base64 of user id).
// Matches the server-side `requireAuth` middleware in server/routes/ai.js.
export const getAuthToken = (user) => (user ? btoa(String(user.id)) : null);
