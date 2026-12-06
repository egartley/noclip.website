import ArrayBufferSlice from "../ArrayBufferSlice";
import { VifUnpackFormat, VifUnpackVL, VifCmd, getVifUnpackFormatByteSize } from "../Common/PS2/VIF";
import { SETDNodePS2BlendMesh, SETDNodePS2Mesh } from "./bin_mrb";

const enum VUAddress {
    POSITION = 1,
    NORMAL = 0x21,
    COLOR = 0x41,
    UV = 0x61,
    STRIP = 0xC1
}

interface VifUnpack {
    address: number;
    format: VifUnpackFormat;
    componentCount: number;
    vl: VifUnpackVL;
    unsigned: boolean;
    count: number;
    offset: number;
}

interface DecodedBatch {
    vertexCount: number;
    stripLengths: number[];
    positions: number[];
    normals: number[];
    colors: number[];
    uvs: number[];
}

export interface SETDMeshGroup {
    shaderNode: number;
    vertexCount: number;
    triangleCount: number;
    positions: Float32Array;
    normals: Float32Array;
    colors: Float32Array;
    uvs: Float32Array;
    indices: Uint32Array;
}

export interface SETDMeshGeometry {
    groups: SETDMeshGroup[];
    vertexCount: number;
    triangleCount: number;
}

type Batch = Map<number, VifUnpack>;

class VifParser {
    public offset: number = 0;

    constructor(private data: DataView) {

    }

    public getBatch(): Batch | null {
        const batch: Batch = new Map();
        while (this.offset + 4 <= this.data.byteLength) {
            const code = this.data.getUint32(this.offset, true);
            this.offset += 4;
            const imm = code & 0xFFFF;
            const num = (code >>> 16) & 0xFF;
            const cmd = (code >>> 24) & 0x7F;

            if ((cmd & VifCmd.UNPACK_MASK) === VifCmd.UNPACK_MASK) {
                const format: VifUnpackFormat = cmd & VifCmd.UNPACK_PARAM;
                const count = num || 256;
                const size = Math.ceil(getVifUnpackFormatByteSize(format) * count / 4) * 4;
                const addr = imm & 0x3FF;
                if (!batch.has(addr)) {
                    batch.set(addr, {
                        address: addr, format, componentCount: ((format >>> 2) & 3) + 1, vl: format & 3,
                        unsigned: ((imm >>> 14) & 1) === 1, count, offset: this.offset,
                    });
                }
                this.offset += size;
                continue;
            }

            switch (cmd as VifCmd) {
                case VifCmd.MSCAL:
                case VifCmd.MSCALF:
                case VifCmd.MSCNT:
                    return batch;
                case VifCmd.STMASK:
                    this.offset += 4;
                    break;
                case VifCmd.STROW:
                case VifCmd.STCOL:
                    this.offset += 16;
                    break;
                case VifCmd.DIRECT:
                case VifCmd.DIRECTHL:
                    this.offset += (imm || 65536) * 16;
                    break;
                case VifCmd.MPG:
                    this.offset += (num || 256) * 8;
                    break;
                default:
                    break;
            }
        }
        return null;
    }

    public getBatches(offset: number, count: number): Batch[] {
        this.offset = offset;
        const batches: Batch[] = [];
        for (let i = 0; i < count; i++) {
            const batch = this.getBatch();
            if (batch === null) {
                throw new Error(`MSH ended after ${i} of ${count} batches (mesh offset 0x${offset.toString(16)})`);
            }
            batches.push(batch);
        }
        return batches;
    }

    public getUnpackValues(unpack: VifUnpack, vertexCount: number): number[] {
        if (unpack.vl === VifUnpackVL.VL_5) {
            throw new Error(`Unsupported UNPACK format: V4_5`);
        }
        const n = Math.min(vertexCount, unpack.count) * unpack.componentCount;
        const values: number[] = Array(n);
        let offs = unpack.offset;
        for (let i = 0; i < n; i++) {
            switch (unpack.vl) {
                case VifUnpackVL.VL_32:
                    values[i] = this.data.getFloat32(offs, true);
                    offs += 4;
                    break;
                case VifUnpackVL.VL_16:
                    values[i] = unpack.unsigned ? this.data.getUint16(offs, true) : this.data.getInt16(offs, true);
                    offs += 2;
                    break;
                case VifUnpackVL.VL_8:
                    values[i] = unpack.unsigned ? this.data.getUint8(offs) : this.data.getInt8(offs);
                    offs += 1;
                    break;
                default:
                    throw new Error(`Unsupported UNPACK format: ${unpack.format}`);
            }
        }
        return values;
    }
}

export class SETDMSH {
    private parser: VifParser;

    constructor(data: ArrayBufferSlice) {
        if (data.byteLength === 0) {
            console.warn("Empty msh file!");
        }
        this.parser = new VifParser(data.createDataView());
    }

    public getMesh(node: SETDNodePS2Mesh | SETDNodePS2BlendMesh): SETDMeshGeometry {
        let batchCount = 0;
        for (const strip of node.shaderStrips) {
            batchCount += strip >>> 16;
        }
        const batches = this.parser.getBatches(node.meshOffset, batchCount);

        const groups: SETDMeshGroup[] = [];
        let vertexCount = 0;
        let triangleCount = 0;
        for (let i = 0; i < node.shaderStrips.length; i++) {
            const first = node.shaderStrips[i] & 0xFFFF;
            const count = node.shaderStrips[i] >>> 16;
            const group = this.getShaderGroup(node.shaderNodes[i], batches.slice(first, first + count));
            vertexCount += group.vertexCount;
            triangleCount += group.triangleCount;
            groups.push(group);
        }
        return { groups, vertexCount, triangleCount };
    }

    private getShaderGroup(shaderNodeId: number, batches: Batch[]): SETDMeshGroup {
        const positions: number[] = [];
        const normals: number[] = [];
        const colors: number[] = [];
        const texCoords: number[] = [];
        const indices: number[] = [];

        let pending: Batch | null = null;
        for (let batch of batches) {
            if (!batch.has(VUAddress.STRIP)) {
                if (batch.has(VUAddress.POSITION)) {
                    pending = batch;
                }
                continue;
            }
            if (pending !== null) {
                batch = new Map([...pending, ...batch]);
                pending = null;
            }

            const decoded = this.decodeBatch(batch);
            const base = positions.length / 3;
            let start = base;
            for (const length of decoded.stripLengths) {
                for (let j = 0; j < length - 2; j++) {
                    const a = start + j;
                    if (j % 2 === 0) {
                        indices.push(a, a + 1, a + 2);
                    } else {
                        indices.push(a, a + 2, a + 1);
                    }
                }
                start += length;
            }
            positions.push(...decoded.positions);
            normals.push(...decoded.normals);
            colors.push(...decoded.colors);
            texCoords.push(...decoded.uvs);
        }

        return {
            shaderNode: shaderNodeId,
            vertexCount: positions.length / 3,
            triangleCount: indices.length / 3,
            positions: new Float32Array(positions),
            normals: new Float32Array(normals),
            colors: new Float32Array(colors),
            uvs: new Float32Array(texCoords),
            indices: new Uint32Array(indices)
        };
    }

    private decodeBatch(batch: Batch): DecodedBatch {
        const stripUnpack = batch.get(VUAddress.STRIP)!;
        const strip = this.parser.getUnpackValues(stripUnpack, stripUnpack.count);
        const vertexCount = strip[0];
        const stripLengths: number[] = [];
        for (let i = 1; i < strip.length && strip[i] !== 0; i++) {
            stripLengths.push(strip[i] / 3);
        }

        const positions = this.getAttribute(batch, VUAddress.POSITION, vertexCount, 3, 0);

        let normals = this.getAttribute(batch, VUAddress.NORMAL, vertexCount, 3, 0);
        if (batch.get(VUAddress.NORMAL)?.vl === VifUnpackVL.VL_16) {
            normals = normals.map((v) => v / 32768);
        }

        let colors = this.getAttribute(batch, VUAddress.COLOR, vertexCount, 4, 1);
        if (batch.get(VUAddress.COLOR)?.vl === VifUnpackVL.VL_8) {
            colors = colors.map((v) => v / 255);
        } else {
            colors = colors.map((v) => Math.min(1, Math.max(0, v)));
        }

        const texCoords = this.getAttribute(batch, VUAddress.UV, vertexCount, 2, 0);

        return { vertexCount, stripLengths, positions, normals, colors, uvs: texCoords };
    }

    private getAttribute(batch: Batch, addr: VUAddress, vertexCount: number, componentCount: number, fill: number): number[] {
        const unpack = batch.get(addr);
        if (unpack === undefined) {
            return Array(vertexCount * componentCount).fill(fill);
        }
        return this.parser.getUnpackValues(unpack, vertexCount);
    }
}
