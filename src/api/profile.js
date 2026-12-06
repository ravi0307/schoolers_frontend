import client from "./client";

/**
 * The signed-in user's own profile.
 *
 * There is no user id in any call: the backend resolves the account from the
 * access token, so this module can never be pointed at another person.
 */
export const getMyProfile = () =>
  client.get("/auth/me/profile").then((r) => r.data);

/**
 * Save a profile edit. Only the fields the server advertises in
 * `editable_fields` are accepted; everything else is rejected with 403.
 */
export const updateMyProfile = (fields) =>
  client.patch("/auth/me/profile", fields).then((r) => r.data);

/** Upload or replace the account photo (JPEG/PNG/WebP, 2 MB or smaller). */
export const uploadAvatar = (file) => {
  const form = new FormData();
  form.append("file", file);
  return client
    .post("/auth/me/avatar", form, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((r) => r.data);
};

/** Remove the account photo; the UI falls back to the name's initials. */
export const removeAvatar = () =>
  client.delete("/auth/me/avatar").then((r) => r.data);
