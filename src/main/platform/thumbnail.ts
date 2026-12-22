import type { NativeImage } from "electron";
import type { Thumbnail } from "../ports";

const HEIGHT = 240;

export function createThumbnail(images: {
  createFromBuffer(buffer: Buffer): NativeImage;
}): Thumbnail {
  return (bytes, mediaType) => {
    const image = images.createFromBuffer(Buffer.from(bytes));
    // shortcut: Electron decodes PNG and JPEG only, so GIF and WebP stay whole.
    if (image.isEmpty()) {
      return `data:${mediaType};base64,${Buffer.from(bytes).toString("base64")}`;
    }
    return image.getSize().height > HEIGHT
      ? image.resize({ height: HEIGHT }).toDataURL()
      : image.toDataURL();
  };
}
