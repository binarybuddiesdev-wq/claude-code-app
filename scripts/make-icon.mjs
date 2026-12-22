/** Draws the app's own icon (a prompt sign on a dark tile) to build/icon.png. */
import { mkdirSync, writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";

const SIZE = 512;
const RADIUS = 112;
const TILE = [31, 31, 31, 255];
const MARK = [198, 97, 63, 255];

/** @typedef {readonly [number, number]} Point */

/**
 * Distance from a point to the segment a-b.
 * @param {number} x
 * @param {number} y
 * @param {Point} a
 * @param {Point} b
 */
function distance(x, y, [ax, ay], [bx, by]) {
  const length = (bx - ax) ** 2 + (by - ay) ** 2;
  const along = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length;
  const t = Math.min(1, Math.max(0, along));
  return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
}

/** @type {readonly (readonly [Point, Point])[]} */
const STROKES = [
  [
    [136, 156],
    [256, 256],
  ],
  [
    [256, 256],
    [136, 356],
  ],
  [
    [280, 362],
    [384, 362],
  ],
];

/**
 * @param {number} x
 * @param {number} y
 */
function pixel(x, y) {
  const dx = Math.max(RADIUS - x, 0, x - (SIZE - RADIUS));
  const dy = Math.max(RADIUS - y, 0, y - (SIZE - RADIUS));
  if (Math.hypot(dx, dy) > RADIUS) return [0, 0, 0, 0];
  return STROKES.some(([a, b]) => distance(x, y, a, b) <= 24) ? MARK : TILE;
}

/**
 * @param {string} type
 * @param {Buffer} data
 */
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), data.length + 8);
  return out;
}

const header = Buffer.alloc(13);
header.writeUInt32BE(SIZE, 0);
header.writeUInt32BE(SIZE, 4);
header.set([8, 6], 8);
const rows = Buffer.concat(
  Array.from({ length: SIZE }, (_, y) =>
    Buffer.from([
      0,
      ...Array.from({ length: SIZE }, (_, x) => pixel(x + 0.5, y + 0.5)).flat(),
    ]),
  ),
);
mkdirSync("build", { recursive: true });
writeFileSync(
  "build/icon.png",
  Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]),
);
