# Avatars and logos

Contact photos live in Supabase Storage at `avatars/{userId}/{personId}.jpg`. The `people.has_avatar` boolean (maintained by API write paths on upload/delete) gates whether the API returns a public URL in `Contact.avatar` or `null`.

## Read path

`resolveContactAvatarUrl()` in the API checks `has_avatar` before constructing the storage URL. Clients should treat `avatar: null` as “show initials” — no phantom requests or 404 fallbacks.

## Write path

All avatar uploads and deletes go through `avatar-storage.ts` helpers that update both storage and `has_avatar` together.

## Components

Use `PersonAvatar` / `ContactAvatar` / Mantine `Avatar` with `name` + `color` for initials fallback when `avatar` is null.

To let the user change a photo, use `PhotoButton` from `@bondery/mantine-next`. `ContactPhotoButton` in the webapp is the example.

- The photo is the button. Do not add a camera badge or an edit icon.
- With a photo, a click opens a menu on desktop and a sheet on a phone: Upload new photo, Adjust photo, then Remove photo in its own group.
- Without a photo, a click opens the file picker at once.
- `ImageCropper` fits the photo in a circle. `cropImage` returns a square JPEG, because phones and exports do not show a circle.
- Only the crop is stored. Adjust starts from the saved crop, so it can zoom in and not out.
- A failure is an error notification. The crop dialog stays open, so the position is not lost.

LinkedIn company/school logos use the separate `linkedin-logos` bucket and are unrelated to `has_avatar`.

## Checklist

- [ ] `avatar: null` renders initials — no fetch to storage URL
- [ ] Avatar upload/delete goes through API helpers (updates `has_avatar`)
- [ ] A photo the user can change uses `PhotoButton`, `ImageCropper` and `cropImage`
- [ ] LinkedIn logos not confused with contact avatars
