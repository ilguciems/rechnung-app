/**
 * Builds the sRGB ICC profile that PDF/A needs as a destination profile.
 *
 * PDF/A-3 forbids an uncalibrated `/DeviceRGB` unless the document carries an
 * OutputIntent pointing at a valid ICC profile (ISO 19005-3, 6.2.4.3), and it
 * rejects the transparency our table borders produce for the same reason
 * (6.2.2 / 6.2.4.3). The profile is generated rather than shipped as a binary so
 * the repository owns it outright: the widely copied `sRGB IEC61966-2.1` file is
 * Hewlett-Packard's, and its redistribution terms are a legal question nobody
 * wants in a dependency graph.
 *
 * The result is a well-formed ICC v2.1 matrix/TRC display profile: the sRGB
 * primaries adapted to the D50 PCS, the sRGB tone curve sampled into a 1024
 * entry table, and the nine tags a matrix profile requires. It is colour
 * equivalent to the reference file — same primaries, same curve — which is all
 * PDF/A asks for.
 */

const ICC_VERSION = 0x0210_0000;
const TAG_TABLE_ENTRIES = 9;

export const SRGB_PROFILE_NAME = "sRGB IEC61966-2.1";

/**
 * Tag data is 4-byte aligned (ICC.1, 7); the padding belongs to neither the tag
 * size nor its content.
 */
const align4 = (value: number) => (value + 3) & ~3;

const s15Fixed16 = (value: number) => Math.round(value * 65536) >>> 0;

const textTag = (signature: string, text: string): Uint8Array => {
  const bytes = new TextEncoder().encode(text);
  const view = new Uint8Array(8 + bytes.length + 1);

  view.set(new TextEncoder().encode(signature), 0);
  view.set(bytes, 8);

  return view;
};

const descriptionTag = (text: string): Uint8Array => {
  const bytes = new TextEncoder().encode(`${text}\0`);
  // textDescriptionType: ASCII, then the (empty) Unicode and ScriptCode halves.
  const view = new Uint8Array(8 + 4 + bytes.length + 4 + 4 + 2 + 67);
  const data = new DataView(view.buffer);

  view.set(new TextEncoder().encode("desc"), 0);
  data.setUint32(8, bytes.length);
  view.set(bytes, 12);
  data.setUint32(12 + bytes.length, 0);
  data.setUint32(16 + bytes.length, 0);

  return view;
};

const xyzTag = (red: number, green: number, blue: number): Uint8Array => {
  const view = new Uint8Array(20);
  const data = new DataView(view.buffer);

  view.set(new TextEncoder().encode("XYZ "), 0);
  data.setUint32(8, s15Fixed16(red));
  data.setUint32(12, s15Fixed16(green));
  data.setUint32(16, s15Fixed16(blue));

  return view;
};

/**
 * The sRGB transfer function, sampled the way the reference profile does it.
 * A plain gamma curve would be smaller but would describe a different display.
 */
const srgbCurveTag = (): Uint8Array => {
  const samples = 1024;
  const view = new Uint8Array(12 + samples * 2);
  const data = new DataView(view.buffer);

  view.set(new TextEncoder().encode("curv"), 0);
  data.setUint32(8, samples);

  for (let i = 0; i < samples; i++) {
    const encoded = i / (samples - 1);
    const linear =
      encoded <= 0.04045 ? encoded / 12.92 : ((encoded + 0.055) / 1.055) ** 2.4;

    data.setUint16(12 + i * 2, Math.round(linear * 65535));
  }

  return view;
};

/**
 * sRGB primaries and white point, adapted to the D50 profile connection space
 * (the values from the sRGB specification's reference profile).
 */
const SRGB_PRIMARIES = {
  red: [0.436_07, 0.222_49, 0.013_93],
  green: [0.385_15, 0.716_87, 0.097_08],
  blue: [0.143_07, 0.060_62, 0.713_93],
  white: [0.964_2, 1, 0.824_91],
} as const;

let cached: Uint8Array | null = null;

/** The profile as ICC bytes. Built once and shared by every rendered document. */
export function getSrgbProfile(): Uint8Array {
  if (cached) return cached;

  const curve = srgbCurveTag();
  const tags: Array<[string, Uint8Array]> = [
    ["bTRC", curve],
    ["bXYZ", xyzTag(...SRGB_PRIMARIES.blue)],
    ["cprt", textTag("text", "No copyright, use freely")],
    ["desc", descriptionTag(SRGB_PROFILE_NAME)],
    ["gTRC", curve],
    ["gXYZ", xyzTag(...SRGB_PRIMARIES.green)],
    ["rTRC", curve],
    ["rXYZ", xyzTag(...SRGB_PRIMARIES.red)],
    ["wtpt", xyzTag(...SRGB_PRIMARIES.white)],
  ];

  const dataOffset = 128 + 4 + TAG_TABLE_ENTRIES * 12;

  // rTRC, gTRC and bTRC point at the same curve: identical data may be stored
  // once, so the offsets follow object identity rather than the tag name.
  const blocks: Array<{ offset: number; bytes: Uint8Array }> = [];
  const offsetOf = new Map<Uint8Array, number>();
  let size = dataOffset;

  for (const [, bytes] of tags) {
    if (offsetOf.has(bytes)) continue;

    offsetOf.set(bytes, size);
    blocks.push({ offset: size, bytes });
    size = align4(size + bytes.length);
  }

  const profile = new Uint8Array(size);
  const view = new DataView(profile.buffer);

  // header
  view.setUint32(0, size);
  view.setUint32(4, 0);
  view.setUint32(8, ICC_VERSION);
  profile.set(new TextEncoder().encode("mntr"), 12);
  profile.set(new TextEncoder().encode("RGB "), 16);
  profile.set(new TextEncoder().encode("XYZ "), 20);
  view.setUint16(24, 2026);
  view.setUint16(26, 1);
  view.setUint16(28, 1);
  profile.set(new TextEncoder().encode("acsp"), 36);
  profile.set(new TextEncoder().encode("MSFT"), 40);
  view.setUint32(64, 0);
  view.setUint32(68, 0x0000_f6d6);
  view.setUint32(72, 0x0001_0000);
  view.setUint32(76, 0x0000_d32d);

  // tag table
  view.setUint32(128, TAG_TABLE_ENTRIES);

  tags.forEach(([signature, bytes], index) => {
    const entry = 132 + index * 12;

    profile.set(new TextEncoder().encode(signature), entry);
    view.setUint32(entry + 4, offsetOf.get(bytes) ?? dataOffset);
    view.setUint32(entry + 8, bytes.length);
  });

  for (const { offset, bytes } of blocks) {
    profile.set(bytes, offset);
  }

  cached = profile;

  return profile;
}
