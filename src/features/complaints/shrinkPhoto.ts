const MAX_SIDE = 2000;
const MAX_BYTES = 5 * 1024 * 1024; // the most the API takes

/** What a file picker may offer. An iPhone turns its own format into JPEG when it sees this list. */
export const PHOTO_TYPES = 'image/jpeg,image/png,image/webp';

/**
 * Draws the photo again as a smaller JPEG. That makes the upload quick, and leaves out what is hidden in the file,
 * such as where the photo was taken. Throws when the browser can't read the file as a photo.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const pen = canvas.getContext('2d');
    if (!pen) throw new Error('This browser cannot draw photos');
    pen.fillStyle = '#fff'; // JPEG has no transparency
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob || blob.size > MAX_BYTES) throw new Error('The photo is too big');
    return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
  } finally {
    image.close();
  }
}
