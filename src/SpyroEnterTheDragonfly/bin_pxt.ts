import ArrayBufferSlice from "../ArrayBufferSlice";
import { GSPixelStorageFormat, GSRegister } from "../Common/PS2/GS";
import { GfxDevice, GfxFormat, GfxTexture, GfxTextureDimension, GfxTextureUsage } from "../gfx/platform/GfxPlatform";

const enum GIFFlag {
    PACKED = 0,
    REGLIST = 1,
    IMAGE = 2
}

const GIF_REGS_AD = 0xE;

interface GSTransfer {
    format: GSPixelStorageFormat;
    width: number;
    height: number;
    data: Uint8Array;
}

interface TextureMip {
    width: number;
    height: number;
    pixels: Uint8Array;
}

export interface SETDPXT {
    id: number; // c6hash of the pixelmap name
    format: GSPixelStorageFormat;
    width: number;
    height: number;
    mips: TextureMip[];
}

function clampAlpha(a: number): number {
    return a >= 0x80 ? 0xFF : a << 1;
}

function getTransfers(data: ArrayBufferSlice): GSTransfer[] {
    const view = data.createDataView();
    const bytes = data.createTypedArray(Uint8Array);
    const transfers: GSTransfer[] = [];
    let format = GSPixelStorageFormat.PSMCT32;
    let width = 0;
    let height = 0;

    let offset = 0;
    while (offset + 16 <= view.byteLength) {
        const nloop = view.getUint32(offset, true) & 0x7FFF;
        const flag: GIFFlag = (view.getUint32(offset + 4, true) >>> 26) & 3;
        const regs = view.getUint32(offset + 8, true) & 0xF;

        if (flag === GIFFlag.PACKED && nloop > 0 && regs === GIF_REGS_AD) {
            for (let i = 0; i < nloop; i++) {
                const q = offset + 16 + i * 16;
                switch (view.getUint8(q + 8) as GSRegister) {
                    case GSRegister.BITBLTBUF:
                        format = view.getUint8(q + 7) & 0x3F;
                        break;
                    case GSRegister.TRXREG:
                        width = view.getUint32(q, true) & 0xFFF;
                        height = view.getUint32(q + 4, true) & 0xFFF;
                        break;
                    default:
                        break;
                }
            }
            offset += 16 + nloop * 16;
        } else if (flag === GIFFlag.IMAGE && nloop > 0) {
            transfers.push({ format, width, height, data: bytes.subarray(offset + 16, offset + 16 + nloop * 16) });
            offset += 16 + nloop * 16;
        } else {
            // VIF codes, padding
            offset += 16;
        }
    }
    return transfers;
}

function decodePXT(data: ArrayBufferSlice, id: number): SETDPXT {
    const transfers = getTransfers(data);

    const indexed = transfers.length > 1 && transfers[0].format === GSPixelStorageFormat.PSMCT32 &&
        (transfers[1].format === GSPixelStorageFormat.PSMT8 || transfers[1].format === GSPixelStorageFormat.PSMT4);
    const format = indexed ? transfers[1].format : GSPixelStorageFormat.PSMCT32;
    const levelTransfers = indexed ? transfers.slice(1) : transfers;

    let palette: Uint8Array | null = null;
    if (indexed) {
        const clut = transfers[0].data;
        const count = format === GSPixelStorageFormat.PSMT8 ? 256 : 16;
        palette = new Uint8Array(count * 4);
        for (let i = 0; i < count; i++) {
            const csm1Index = (i & 0xE7) | ((i & 8) << 1) | ((i & 16) >>> 1);
            const j = (format === GSPixelStorageFormat.PSMT8 ? csm1Index : i) * 4;
            palette[i * 4] = clut[j];
            palette[i * 4 + 1] = clut[j + 1];
            palette[i * 4 + 2] = clut[j + 2];
            palette[i * 4 + 3] = clampAlpha(clut[j + 3]);
        }
    }

    const mips: TextureMip[] = levelTransfers.map((transfer) => {
        const { width, height, data: src } = transfer;
        const pixelCount = width * height;
        const pixels = new Uint8Array(pixelCount * 4);
        for (let i = 0; i < pixelCount; i++) {
            const o = i * 4;
            if (format === GSPixelStorageFormat.PSMCT32) {
                pixels[o + 0] = src[o + 0];
                pixels[o + 1] = src[o + 1];
                pixels[o + 2] = src[o + 2];
                pixels[o + 3] = clampAlpha(src[o + 3]);
                continue;
            }
            const index = format === GSPixelStorageFormat.PSMT8 ? src[i] : (i & 1 ? src[i >>> 1] >>> 4 : src[i >>> 1] & 0xF);
            pixels[o + 0] = palette![index * 4 + 0];
            pixels[o + 1] = palette![index * 4 + 1];
            pixels[o + 2] = palette![index * 4 + 2];
            pixels[o + 3] = palette![index * 4 + 3];
        }
        return { width, height, pixels };
    });

    return { id, format, width: mips[0].width, height: mips[0].height, mips };
}

export class SETDPXTBundle {
    public textures = new Map<number, SETDPXT>();

    constructor(list: ArrayBufferSlice, bundle: ArrayBufferSlice) {
        // list = pxttoccoag.zzz, bundle = pxtcoag.zzz
        if (list.byteLength < 0x10) {
            return;
        }
        const data = list.createDataView();
        const count = data.getUint32(0x0C, true);
        for (let i = 0; i < count; i++) {
            const entry = 16 + i * 16;
            const id = data.getUint32(entry, true);
            const offset = data.getUint32(entry + 4, true) - list.byteLength;
            const size = data.getUint32(entry + 8, true);
            if (offset < 0 || offset + size > bundle.byteLength) {
                console.warn(`PXT ${id.toString(16).padStart(8, "0")} lies outside the bundle`);
            } else {
                this.textures.set(id, decodePXT(bundle.subarray(offset, size), id));
            }
        }
    }
}

export class SETDTexture {
    public gfxTexture: GfxTexture;

    constructor(device: GfxDevice, public id: number, public width: number, public height: number, public format: GSPixelStorageFormat, rgba: Uint8Array[]) {
        const gfxTexture = device.createTexture({
            width, height,
            pixelFormat: GfxFormat.U8_RGBA_NORM,
            usage: GfxTextureUsage.Sampled,
            dimension: GfxTextureDimension.n2D,
            depthOrArrayLayers: 1,
            numLevels: rgba.length
        });
        device.uploadTextureData(gfxTexture, 0, rgba);
        device.setResourceName(gfxTexture, id.toString(16).padStart(8, "0") + ".pxt");
        this.gfxTexture = gfxTexture;
    }
}
