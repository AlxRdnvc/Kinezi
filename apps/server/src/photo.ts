import { crc32, deflateSync } from "node:zlib";
import { PHOTO_SIZE } from "@kinezi/protocol/identity";

function chunk(kind: string, data: Buffer) {
  const bytes = Buffer.alloc(12 + data.length);
  bytes.writeUInt32BE(data.length);
  bytes.write(kind, 4, "ascii");
  data.copy(bytes, 8);
  bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4);
  return bytes;
}

// Accept only a fixed raster. No uploaded file format, metadata or scripts survive.
export function makePhoto(rgba: Buffer) {
  const stride = PHOTO_SIZE * 4;
  if (rgba.length !== stride * PHOTO_SIZE) throw Error("INVALID_RASTER");
  const header = Buffer.alloc(13);
  header.writeUInt32BE(PHOTO_SIZE);
  header.writeUInt32BE(PHOTO_SIZE, 4);
  header[8] = 8;
  header[9] = 6;
  const pixels = Buffer.alloc((stride + 1) * PHOTO_SIZE);
  for (let y = 0; y < PHOTO_SIZE; y++)
    rgba.copy(pixels, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
