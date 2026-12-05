import { mat4, vec2, vec3, vec4 } from "gl-matrix";

export class SETDParser {
    public offset: number = 0;
    private decoder = new TextDecoder();

    constructor(private data: DataView) {

    }

    public getU16() {
        const v = this.data.getUint16(this.offset, true);
        this.offset += 2;
        return v;
    }

    public getS16() {
        const v = this.data.getInt16(this.offset, true);
        this.offset += 2;
        return v;
    }

    public getU32() {
        const v = this.data.getUint32(this.offset, true);
        this.offset += 4;
        return v;
    }

    public getS32() {
        const v = this.data.getInt32(this.offset, true);
        this.offset += 4;
        return v;
    }

    public getFloat() {
        const v = this.data.getFloat32(this.offset, true);
        this.offset += 4;
        return v;
    }

    public getBoolean() {
        return this.getByte() === 1;
    }

    public getByte() {
        return this.data.getUint8(this.offset++);
    }

    public getBytes(n: number): Uint8Array {
        const data = new Uint8Array(this.data.buffer, this.offset, n);
        this.offset += n;
        return data;
    }

    public getAlignedString() {
        const len = this.getU32();
        return this.decoder.decode(this.getBytes(len));
    }

    public getVec2(): vec2 {
        return vec2.fromValues(this.getFloat(), this.getFloat());
    }

    public getVec3(): vec3 {
        return vec3.fromValues(this.getFloat(), this.getFloat(), this.getFloat());
    }

    public getVec4(): vec4 {
        return vec4.fromValues(this.getFloat(), this.getFloat(), this.getFloat(), this.getFloat());
    }

    public getMat4(): mat4 {
        return mat4.fromValues(
            this.getFloat(), this.getFloat(), this.getFloat(), this.getFloat(),
            this.getFloat(), this.getFloat(), this.getFloat(), this.getFloat(),
            this.getFloat(), this.getFloat(), this.getFloat(), this.getFloat(),
            this.getFloat(), this.getFloat(), this.getFloat(), this.getFloat()
        );
    }
}
