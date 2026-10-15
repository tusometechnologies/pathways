// Shrinks phone photos before upload: long side ≤ 1800 px, JPEG quality 0.8.
// A 4 MB camera photo usually becomes 300–600 KB, which matters on mobile data.
// PDFs and small images are sent unchanged.

const MAX_SIDE = 1800;

export const compressImage = async (file: File): Promise<File> => {
  if (!file.type.startsWith("image/") || file.size < 400_000) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.8));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
};

export const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
