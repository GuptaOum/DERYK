// Ported from Lidar-Simulator's frontend/src/lidar/packet.ts — decodes the
// binary LiDAR frames streamed over our /ws/mission-view bridge back into a
// flat Float32Array of world-space [x,y,z,...] positions.

const ENVELOPE_HEADER_SIZE = 12;
const PACKET_HEADER_SIZE = 84;
const ENVELOPE_MAGIC = 'LDC2';
const PACKET_MAGIC = 'LDP2';

function readMagic(view, offset) {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );
}

async function decompressEnvelope(buffer) {
  const view = new DataView(buffer);
  if (buffer.byteLength < ENVELOPE_HEADER_SIZE || readMagic(view, 0) !== ENVELOPE_MAGIC) {
    return buffer;
  }

  const mode = view.getUint8(5);
  const rawSize = view.getUint32(8, true);
  const payload = buffer.slice(ENVELOPE_HEADER_SIZE);
  if (mode === 0) return payload;

  // Mode 3 = DEFLATE (zlib format) — browsers support this natively.
  if (mode === 3) {
    if (!('DecompressionStream' in window)) {
      console.warn('Browser does not support DecompressionStream, returning raw payload');
      return payload;
    }
    try {
      const stream = new Response(payload).body?.pipeThrough(new DecompressionStream('deflate'));
      if (stream) {
        const raw = await new Response(stream).arrayBuffer();
        if (raw.byteLength === rawSize) return raw;
      }
    } catch {
      // Fall through to deflate-raw
    }

    try {
      const stream = new Response(payload).body?.pipeThrough(new DecompressionStream('deflate-raw'));
      if (stream) {
        const raw = await new Response(stream).arrayBuffer();
        if (raw.byteLength === rawSize) return raw;
      }
    } catch (err) {
      console.warn('LiDAR DEFLATE decompression failed:', err);
    }
    return payload;
  }

  // Modes 1 (LZ4) / 2 (ZSTD) aren't natively supported in-browser.
  console.warn(`LiDAR compression mode ${mode} not supported in browser, using raw payload`);
  return payload;
}

function reconstructPositions(ranges, azimuth, elevation, pose) {
  const [px, py, pz, roll, pitch, yaw] = pose;
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);

  const r00 = cy * cp;
  const r01 = cy * sp * sr - sy * cr;
  const r02 = cy * sp * cr + sy * sr;
  const r10 = sy * cp;
  const r11 = sy * sp * sr + cy * cr;
  const r12 = sy * sp * cr - cy * sr;
  const r20 = -sp;
  const r21 = cp * sr;
  const r22 = cp * cr;

  const positions = new Float32Array(ranges.length * 3);
  for (let i = 0; i < ranges.length; i++) {
    const dist = ranges[i];
    const cosEl = Math.cos(elevation[i]);
    const lx = dist * cosEl * Math.cos(azimuth[i]);
    const ly = dist * cosEl * Math.sin(azimuth[i]);
    const lz = dist * Math.sin(elevation[i]);
    const out = i * 3;
    positions[out] = px + r00 * lx + r01 * ly + r02 * lz;
    positions[out + 1] = py + r10 * lx + r11 * ly + r12 * lz;
    positions[out + 2] = pz + r20 * lx + r21 * ly + r22 * lz;
  }
  return positions;
}

export async function decodeLidarFrame(buffer) {
  const packetBuffer = await decompressEnvelope(buffer);
  const view = new DataView(packetBuffer);
  if (packetBuffer.byteLength < PACKET_HEADER_SIZE || readMagic(view, 0) !== PACKET_MAGIC) {
    return new Float32Array(packetBuffer);
  }

  const flags = view.getUint16(6, true);
  const pointCount = view.getUint32(28, true);
  const pose = [
    view.getFloat32(32, true),
    view.getFloat32(36, true),
    view.getFloat32(40, true),
    view.getFloat32(44, true),
    view.getFloat32(48, true),
    view.getFloat32(52, true),
  ];

  let offset = PACKET_HEADER_SIZE;
  const ranges = new Float32Array(packetBuffer, offset, pointCount);
  offset += pointCount * 4;
  const azimuth = new Float32Array(packetBuffer, offset, pointCount);
  offset += pointCount * 4;
  const elevation = new Float32Array(packetBuffer, offset, pointCount);
  offset += pointCount * 4;
  if (flags & 1) {
    offset += pointCount * 4;
  }

  return reconstructPositions(ranges, azimuth, elevation, pose);
}
