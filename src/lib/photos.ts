const MAX_MB = 10;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const PHOTO_RULE = `Photos must be JPG, PNG or WebP, up to ${MAX_MB} MB each.`;
export const goodPhotos = (files: readonly File[]) => files.filter((file) => PHOTO_TYPES.includes(file.type) && file.size <= MAX_MB * 1024 * 1024);
