const LARGE = 2000;
/** Too small to recognise anyone, also when it is made big again. */
const TINY = 20;

async function draw(image: ImageBitmap, size: number, quality: number, name: string): Promise<File> {
  const scale = Math.min(1, size / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("The photo could not be read.");
  return new File([blob], name, { type: "image/jpeg" });
}

/** A lighter photo without the place and time that the camera writes in it, and the copy for families who may not see it (OFF-05). */
export async function preparePhoto(file: File): Promise<{ file: File; blurred: File }> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    return { file: await draw(image, LARGE, 0.85, "photo.jpg"), blurred: await draw(image, TINY, 0.7, "blurred.jpg") };
  } finally {
    image.close();
  }
}
