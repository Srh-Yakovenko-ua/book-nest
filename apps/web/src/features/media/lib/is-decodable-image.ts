export async function isDecodableImage(file: File): Promise<boolean> {
  if (!("createImageBitmap" in window)) return true;
  try {
    const bitmap = await createImageBitmap(file);
    bitmap.close();
    return true;
  } catch {
    return false;
  }
}
