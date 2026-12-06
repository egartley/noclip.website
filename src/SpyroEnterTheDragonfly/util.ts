function md4Words(msg: Uint8Array): Uint32Array {
    // padding 0x80, zeros to 56 mod 64, then 64-bit little-endian bit length
    const padLen = ((msg.length + 8) >>> 6) + 1 << 6;
    const buf = new Uint8Array(padLen);
    buf.set(msg);
    buf[msg.length] = 0x80;
    const view = new DataView(buf.buffer);
    const bits = msg.length * 8;
    view.setUint32(padLen - 8, bits >>> 0, true);
    view.setUint32(padLen - 4, Math.floor(bits / 0x100000000), true);

    const rotl = (v: number, s: number) => (v << s) | (v >>> (32 - s));
    const F = (x: number, y: number, z: number) => (x & y) | (~x & z);
    const G = (x: number, y: number, z: number) => (x & y) | (x & z) | (y & z);
    const H = (x: number, y: number, z: number) => x ^ y ^ z;

    const R1 = [3, 7, 11, 19], R2 = [3, 5, 9, 13], R3 = [3, 9, 11, 15];
    const ORDER3 = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15];

    let a = 0x67452301, b = 0xefcdab89, c = 0x98badcfe, d = 0x10325476;
    const X = new Uint32Array(16);
    for (let off = 0; off < padLen; off += 64) {
        for (let i = 0; i < 16; i++) X[i] = view.getUint32(off + i * 4, true);
        let A = a, B = b, C = c, D = d, t: number;
        for (let k = 0; k < 16; k++) {
            t = rotl((A + F(B, C, D) + X[k]) | 0, R1[k & 3]);
            A = D; D = C; C = B; B = t;
        }
        for (let k = 0; k < 16; k++) {
            t = rotl((A + G(B, C, D) + X[(k & 3) * 4 + (k >>> 2)] + 0x5a827999) | 0, R2[k & 3]);
            A = D; D = C; C = B; B = t;
        }
        for (let k = 0; k < 16; k++) {
            t = rotl((A + H(B, C, D) + X[ORDER3[k]] + 0x6ed9eba1) | 0, R3[k & 3]);
            A = D; D = C; C = B; B = t;
        }
        a = (a + A) | 0; b = (b + B) | 0; c = (c + C) | 0; d = (d + D) | 0;
    }

    return new Uint32Array([a, b, c, d]);
}

// XOR of the four little-endian u32 words of MD4(bytes of s)
export function c6hash(name: string): number {
    const w = md4Words(new TextEncoder().encode(name));
    return (w[0] ^ w[1] ^ w[2] ^ w[3]) >>> 0;
}

// ensure any filenames are always lowercase, otherwise same thing
export function c6hashFilename(filename: string): number {
    return c6hash(filename.toLowerCase());
}
