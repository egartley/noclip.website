import { GfxDevice, GfxBindingLayoutDescriptor, GfxBufferFrequencyHint, GfxBufferUsage, GfxFormat, GfxVertexBufferFrequency, GfxIndexBufferDescriptor, GfxInputLayout, GfxInputLayoutDescriptor, GfxProgram, GfxVertexBufferDescriptor, GfxSampler, GfxTexFilterMode, GfxWrapMode, GfxMipFilterMode, GfxMegaStateDescriptor, GfxBlendMode, GfxBlendFactor, GfxCullMode, GfxFrontFaceMode } from "../gfx/platform/GfxPlatform";
import { GfxRenderHelper } from "../gfx/render/GfxRenderHelper";
import { ViewerRenderInput } from "../viewer";
import { GfxRenderCache } from "../gfx/render/GfxRenderCache";
import { Destroyable } from "../SceneBase";
import { DeviceProgram } from "../Program";
import { GfxShaderLibrary } from "../gfx/helpers/GfxShaderLibrary";
import { createBufferFromData } from "../gfx/helpers/BufferHelpers";
import { setAttachmentStateSimple } from "../gfx/helpers/GfxMegaStateDescriptorHelpers";
import { SETDMeshGroup } from "./bin_msh";
import { fillMatrix4x4, fillVec4 } from "../gfx/helpers/UniformBufferHelpers";
import { SETDMRB, SETDNode, SETDNodeEnvironmentFog, SETDNodeLight, SETDNodePS2Mesh, SETDNodeShader, SETDNodeShaderRenderPass, SETDNodeTexture, SETDNodeType } from "./bin_mrb";
import { SETDMRBTree } from "./scenes";
import { SETDTexture } from "./bin_pxt";
import { c6hashFilename } from "./util";
import { GfxRendererLayer, makeSortKey, setSortKeyDepth } from "../gfx/render/GfxRenderInstManager";
import { computeViewSpaceDepthFromWorldSpacePoint } from "../Camera";
import { AABB } from "../Geometry";
import { TextureMapping } from "../TextureHolder";
import { GSPixelStorageFormat } from "../Common/PS2/GS";
import { mat4, ReadonlyMat4, vec3 } from "gl-matrix";
import { computeSkinnedMeshMatrices, computeWorldMatrices } from "./transform";

class Shader extends DeviceProgram {
    public static a_Position = 0;
    public static a_Color = 1;
    public static a_UV = 2;
    public static ub_SceneParams = 0;
    public static ub_DrawParams = 1;

    public override both = `
precision highp float;

${GfxShaderLibrary.MatrixLibrary}

layout(std140) uniform ub_SceneParams {
    Mat4x4 u_Clip;
    vec4 u_Ambient;
    vec4 u_ViewZ;
    vec4 u_FogColor;
    vec4 u_FogParams; // x = near, y = far, z = max fog amount, w = 1 if has fog
};

layout(std140) uniform ub_DrawParams {
    Mat4x4 u_Model;
    vec4 u_UVRow0;
    vec4 u_UVRow1;
    vec4 u_Misc; // x = texture only, y = alpha is vertex only, z/w = keep alpha in [z, w)
};

uniform sampler2D u_Texture;

varying vec4 v_Color;
varying vec2 v_UV;
varying float v_Fog;

#ifdef VERT
layout(location = 0) in vec3 a_Position;
layout(location = 1) in vec4 a_Color;
layout(location = 2) in vec2 a_UV;

void main() {
    v_Color = a_Color;

    vec3 uv1 = vec3(a_UV, 1.0);
    v_UV = vec2(dot(u_UVRow0.xyz, uv1), dot(u_UVRow1.xyz, uv1));

    vec4 worldPos = UnpackMatrix(u_Model) * vec4(a_Position, 1.0);
    gl_Position = UnpackMatrix(u_Clip) * worldPos;

    float depth = -dot(u_ViewZ, worldPos);
    float fog = clamp((depth - u_FogParams.x) / (u_FogParams.y - u_FogParams.x), 0.0, u_FogParams.z);
    v_Fog = fog * u_FogParams.w * u_UVRow0.w;
}
#endif

#ifdef FRAG
void main() {
    vec4 t = texture(SAMPLER_2D(u_Texture), v_UV);
    vec3 light = min(v_Color.rgb + u_Ambient.rgb, vec3(2.0));
    vec3 rgb = u_Misc.x > 0.5 ? t.rgb : t.rgb * light;
    float a = u_Misc.y > 0.5 ? v_Color.a : t.a * v_Color.a;
    if (a < u_Misc.z || a >= u_Misc.w) {
        discard;
    }
    rgb = mix(rgb, u_FogColor.rgb, v_Fog);
    gl_FragColor = vec4(rgb, a);
}
#endif
    `;
}

const BINDING_LAYOUTS: GfxBindingLayoutDescriptor[] = [{ numUniformBuffers: 2, numSamplers: 1 }];
const INPUT_LAYOUT: GfxInputLayoutDescriptor = {
    vertexAttributeDescriptors: [
        { location: Shader.a_Position, bufferIndex: Shader.a_Position, format: GfxFormat.F32_RGB, bufferByteOffset: 0 },
        { location: Shader.a_Color, bufferIndex: Shader.a_Color, format: GfxFormat.F32_RGBA, bufferByteOffset: 0 },
        { location: Shader.a_UV, bufferIndex: Shader.a_UV, format: GfxFormat.F32_RG, bufferByteOffset: 0 },
    ],
    vertexBufferDescriptors: [
        { byteStride: 12, frequency: GfxVertexBufferFrequency.PerVertex },
        { byteStride: 16, frequency: GfxVertexBufferFrequency.PerVertex },
        { byteStride: 8, frequency: GfxVertexBufferFrequency.PerVertex },
    ],
    indexBufferFormat: GfxFormat.U32_R,
};
const SPECIAL_UVGEN = new Set([2, 19, 20, 27, 28, 30, 31, 32]);
const NO_FOG: Fog = { color: [0, 0, 0, 1], params: [0, 1, 0, 0] };
const ENV_FOG_MATERIAL_ID = 0xB6A99303; // c6hash("envFogMaterial")

interface MaterialDraw {
    megaState: Partial<GfxMegaStateDescriptor>;
    layer: GfxRendererLayer;
    translucent: boolean; // sorted back to front
    alphaMin: number; // fragments with alpha outside [alphaMin, alphaMax) are discarded
    alphaMax: number;
}

interface Material {
    textureMapping: TextureMapping;
    uvRow0: number[];
    uvRow1: number[];
    textureColorOnly: boolean;
    vertexAlphaOnly: boolean;
    draws: MaterialDraw[];
}

interface MeshRenderer {
    worldMatrix: mat4;
    groups: MeshGroupRenderer[];
}

interface Fog {
    color: number[];
    params: number[];
}

interface MeshInstance {
    modelMatrix: mat4;
    group: MeshGroupRenderer;
    worldCenter: vec3;
    mirrored: boolean;
}

interface GroupDraw {
    draw: MaterialDraw;
    megaState: Partial<GfxMegaStateDescriptor>;
    megaStateMirrored: Partial<GfxMegaStateDescriptor>;
    sortKey: number;
}

function getNode(nodesById: Map<number, SETDNode[]>, id: number, ...types: SETDNodeType[]): SETDNode | null {
    return id === 0 ? null : nodesById.get(id)?.find((n) => types.includes(n.type)) ?? null;
}

function getMainPass(shader: SETDNodeShader): SETDNodeShaderRenderPass | null {
    const isMain = (p: SETDNodeShaderRenderPass) => p.blendStages.length > 0 && !SPECIAL_UVGEN.has(p.blendStages[0].uvGenFunction) &&
        (p.pixelWriteMasks[0] || p.pixelWriteMasks[1] || p.pixelWriteMasks[2]);
    return shader.renderPasses.find(isMain) ?? shader.renderPasses[0] ?? null;
}

function makeSampler(cache: GfxRenderCache, node: SETDNodeTexture): GfxSampler {
    const filter = (mode: number) => mode === 0 ? GfxTexFilterMode.Point : GfxTexFilterMode.Bilinear;
    const mipmapped = node.minFilterMode === 5;
    return cache.createSampler({
        wrapS: node.wrapU ? GfxWrapMode.Repeat : GfxWrapMode.Clamp,
        wrapT: node.wrapV ? GfxWrapMode.Repeat : GfxWrapMode.Clamp,
        minFilter: filter(node.minFilterMode),
        magFilter: filter(node.magFilterMode),
        mipFilter: mipmapped ? GfxMipFilterMode.Linear : GfxMipFilterMode.Nearest,
        minLOD: 0,
        maxLOD: mipmapped ? 100 : 0,
    });
}

function makeTextureMapping(texture: SETDTexture, sampler: GfxSampler): TextureMapping {
    const mapping = new TextureMapping();
    mapping.gfxTexture = texture.gfxTexture;
    mapping.gfxSampler = sampler;
    return mapping;
}

function getUVRows(node: SETDNodeTexture): [number[], number[]] {
    if (!node.useOffsetScale) {
        return [[1, 0, 0], [0, 1, 0]];
    }
    const c = Math.cos(node.uvRotate), s = Math.sin(node.uvRotate);
    const su = node.uvScale[0], sv = node.uvScale[1];
    return [[c * su, -s * su, node.uvOffset[0]], [s * sv, c * sv, node.uvOffset[1]]];
}

function translucentDraw(megaState: Partial<GfxMegaStateDescriptor>, alphaMin: number, alphaMax: number): MaterialDraw {
    return { megaState: { ...megaState, depthWrite: false }, layer: GfxRendererLayer.TRANSLUCENT, translucent: true, alphaMin, alphaMax };
}

// depth-first search of the MRB and its includes (own nodes first)
function findInTree<T>(tree: SETDMRBTree, find: (mrb: SETDMRB) => T | null, visited = new Set<SETDMRBTree>()): T | null {
    if (visited.has(tree)) {
        return null;
    }
    visited.add(tree);
    const found = find(tree.mrb);
    if (found !== null) {
        return found;
    }
    for (const include of tree.includes) {
        const result = findInTree(include.tree, find, visited);
        if (result !== null) {
            return result;
        }
    }
    return null;
}

function findAmbient(mrb: SETDMRB): number[] | null {
    for (const nodes of mrb.graph.nodes.values()) {
        for (const node of nodes) {
            const light = node.data as SETDNodeLight;
            if (node.type === SETDNodeType.LIGHT && light.type === 1 && light.intensity > 1e-9) {
                return [light.color[0], light.color[1], light.color[2]];
            }
        }
    }
    return null;
}

function findFog(mrb: SETDMRB): Fog | null {
    for (const node of mrb.graph.nodes.get(ENV_FOG_MATERIAL_ID) ?? []) {
        if (node.type !== SETDNodeType.ENVIRONMENT_FOG) {
            continue;
        }
        const fog = node.data as SETDNodeEnvironmentFog;
        const near = fog.near * 100, far = fog.far * 100;
        if (near > 100 && far > near) {
            const maxAmount = Math.min(Math.max(fog.saturation, 0), 255) / 255;
            return { color: [fog.color[0], fog.color[1], fog.color[2], 1], params: [near, far, maxAmount, 1] };
        }
    }
    return null;
}

function getCullMode(cullMode: number): GfxCullMode {
    return cullMode === 1 ? GfxCullMode.Back : cullMode === 2 ? GfxCullMode.Front : GfxCullMode.None;
}

function getBounds(positions: Float32Array): AABB {
    const bounds = new AABB();
    if (positions.length < 3) {
        return bounds;
    }
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i + 2 < positions.length; i += 3) {
        for (let j = 0; j < 3; j++) {
            min[j] = Math.min(min[j], positions[i + j]);
            max[j] = Math.max(max[j], positions[i + j]);
        }
    }
    bounds.set(min[0], min[1], min[2], max[0], max[1], max[2]);
    return bounds;
}

class MaterialBuilder {
    private whiteMapping: TextureMapping;

    constructor(private cache: GfxRenderCache, private textures: Map<number, SETDTexture>, whiteTexture: SETDTexture) {
        this.whiteMapping = makeTextureMapping(whiteTexture, cache.createSampler({
            wrapS: GfxWrapMode.Clamp, wrapT: GfxWrapMode.Clamp,
            minFilter: GfxTexFilterMode.Point, magFilter: GfxTexFilterMode.Point, mipFilter: GfxMipFilterMode.Nearest,
            minLOD: 0, maxLOD: 0,
        }));
    }

    public makeDefault(): Material {
        return {
            textureMapping: this.whiteMapping, uvRow0: [1, 0, 0, 0], uvRow1: [0, 1, 0, 0], textureColorOnly: false, vertexAlphaOnly: false,
            draws: [{ megaState: { cullMode: GfxCullMode.None, depthWrite: true }, layer: GfxRendererLayer.OPAQUE, translucent: false, alphaMin: 0, alphaMax: 2 }],
        };
    }

    public build(shader: SETDNodeShader, nodesById: Map<number, SETDNode[]>): Material {
        const material = this.makeDefault();
        const pass = getMainPass(shader);
        if (pass === null) {
            return material;
        }
        const stage = pass.blendStages[0];

        let uvRows: [number[], number[]] = [[1, 0, 0], [0, 1, 0]];
        const texNode = getNode(nodesById, stage.textureNode, SETDNodeType.TEXTURE)?.data as SETDNodeTexture | undefined;
        if (texNode !== undefined && texNode.pixelMaps.length > 0) {
            // pixelMaps.length > 1 is a flipbook; show the current frame
            const frame = Math.min(Math.max(texNode.animationFrame | 0, 0), texNode.pixelMaps.length - 1);
            const texture = this.textures.get(c6hashFilename(texNode.pixelMaps[frame].name));
            if (texture !== undefined) {
                material.textureMapping = makeTextureMapping(texture, makeSampler(this.cache, texNode));
                uvRows = getUVRows(texNode);
            }
        }
        material.uvRow0 = [...uvRows[0], pass.enableFog ? 1 : 0];
        material.uvRow1 = [...uvRows[1], 0];
        material.textureColorOnly = stage.colorOp.operation === 1 && stage.colorOp.arg1 === 5;
        material.vertexAlphaOnly = stage.alphaOp.operation === 1 && stage.alphaOp.arg1 === 7;

        const megaState: Partial<GfxMegaStateDescriptor> = { cullMode: GfxCullMode.None, depthWrite: true };
        switch (pass.blendOperation) {
            case 12:
            case 15:
                setAttachmentStateSimple(megaState, { blendMode: GfxBlendMode.Add, blendSrcFactor: GfxBlendFactor.SrcAlpha, blendDstFactor: GfxBlendFactor.OneMinusSrcAlpha });
                material.draws = [
                    { megaState, layer: (GfxRendererLayer.OPAQUE + 1) as GfxRendererLayer, translucent: false, alphaMin: 0.5, alphaMax: 2 },
                    translucentDraw(megaState, 0.02, 0.5),
                ];
                break;
            case 30:
                setAttachmentStateSimple(megaState, { blendMode: GfxBlendMode.Add, blendSrcFactor: GfxBlendFactor.SrcAlpha, blendDstFactor: GfxBlendFactor.One });
                material.draws = [translucentDraw(megaState, 0.02, 2)];
                break;
            case 3:
                setAttachmentStateSimple(megaState, { blendMode: GfxBlendMode.Add, blendSrcFactor: GfxBlendFactor.One, blendDstFactor: GfxBlendFactor.One });
                material.draws = [translucentDraw(megaState, 0.02, 2)];
                break;
            default:
                break;
        }
        return material;
    }
}

class FrustumCuller {
    private planes = new Float32Array(16);

    public update(m: ReadonlyMat4): void {
        let o = 0;
        for (const k of [0, 1]) {
            for (const sign of [1, -1]) {
                for (let col = 0; col < 4; col++) {
                    this.planes[o++] = m[col * 4 + 3] + sign * m[col * 4 + k];
                }
            }
        }
    }

    public isVisible(bounds: Float32Array, i: number): boolean {
        const b = i * 6, p = this.planes;
        for (let o = 0; o < 16; o += 4) {
            const x = p[o] >= 0 ? bounds[b + 3] : bounds[b];
            const y = p[o + 1] >= 0 ? bounds[b + 4] : bounds[b + 1];
            const z = p[o + 2] >= 0 ? bounds[b + 5] : bounds[b + 2];
            if (p[o] * x + p[o + 1] * y + p[o + 2] * z + p[o + 3] < 0) {
                return false;
            }
        }
        return true;
    }
}

export class LevelRenderer implements Destroyable {
    private mrbRenderers = new Map<SETDMRBTree, MRBRenderer>();
    private instances: MeshInstance[] = [];
    private instanceBounds: Float32Array;
    private culler = new FrustumCuller();
    private maxDepth = 1;
    private gfxProgram: GfxProgram;
    private whiteTexture: SETDTexture;
    private ambient: number[];
    private fog: Fog;

    constructor(cache: GfxRenderCache, tree: SETDMRBTree, private textures: Map<number, SETDTexture>) {
        this.gfxProgram = cache.createProgram(new Shader());
        this.whiteTexture = new SETDTexture(cache.device, 0, 1, 1, GSPixelStorageFormat.PSMCT32, [new Uint8Array([0xFF, 0xFF, 0xFF, 0xFF])]);
        this.ambient = findInTree(tree, findAmbient) ?? [1, 1, 1];
        this.fog = findInTree(tree, findFog) ?? NO_FOG;

        const bounds: number[] = [];
        const materials = new MaterialBuilder(cache, textures, this.whiteTexture);
        const inputLayout = cache.createInputLayout(INPUT_LAYOUT);
        this.addInstance(tree, mat4.create(), bounds, (t) => new MRBRenderer(cache, t, materials, inputLayout));
        this.instanceBounds = new Float32Array(bounds);

        if (this.instances.length > 0) {
            const min = vec3.fromValues(Infinity, Infinity, Infinity), max = vec3.fromValues(-Infinity, -Infinity, -Infinity);
            for (const instance of this.instances) {
                vec3.min(min, min, instance.worldCenter);
                vec3.max(max, max, instance.worldCenter);
            }
            this.maxDepth = Math.max(1, 2 * vec3.distance(min, max));
        }
    }

    private addInstance(tree: SETDMRBTree, instanceMatrix: mat4, bounds: number[], createMRB: (tree: SETDMRBTree) => MRBRenderer): void {
        let mrb = this.mrbRenderers.get(tree);
        if (mrb === undefined) {
            mrb = createMRB(tree);
            this.mrbRenderers.set(tree, mrb);
        }
        for (const mesh of mrb.meshes) {
            const modelMatrix = mat4.mul(mat4.create(), instanceMatrix, mesh.worldMatrix);
            const mirrored = mat4.determinant(modelMatrix) < 0;
            for (const group of mesh.groups) {
                const worldCenter = vec3.transformMat4(vec3.create(), group.localCenter, modelMatrix);
                this.instances.push({ modelMatrix, group, worldCenter, mirrored });
                const worldBounds = new AABB();
                worldBounds.transform(group.localBounds, modelMatrix);
                bounds.push(worldBounds.min[0], worldBounds.min[1], worldBounds.min[2], worldBounds.max[0], worldBounds.max[1], worldBounds.max[2]);
            }
        }
        for (const include of tree.includes) {
            const loaderMatrix = mrb.worldMatrices.get(include.loaderNode) ?? mat4.create();
            this.addInstance(include.tree, mat4.mul(mat4.create(), instanceMatrix, loaderMatrix), bounds, createMRB);
        }
    }

    public prepareToRender(device: GfxDevice, renderHelper: GfxRenderHelper, viewerInput: ViewerRenderInput) {
        const camera = viewerInput.camera;
        const template = renderHelper.renderInstManager.pushTemplate();
        template.setGfxProgram(this.gfxProgram);
        template.setBindingLayouts(BINDING_LAYOUTS);
        template.setUniformBuffer(renderHelper.uniformBuffer);

        let offs = template.allocateUniformBuffer(Shader.ub_SceneParams, 32);
        const d = template.mapUniformBufferF32(Shader.ub_SceneParams);
        const v = camera.viewMatrix, fog = this.fog;
        // u_Clip (16)
        offs += fillMatrix4x4(d, offs, camera.clipFromWorldMatrix);
        // u_Ambient (4)
        offs += fillVec4(d, offs, this.ambient[0], this.ambient[1], this.ambient[2], 1);
        // u_ViewZ (4)
        offs += fillVec4(d, offs, v[2], v[6], v[10], v[14]);
        // u_FogColor (4)
        offs += fillVec4(d, offs, fog.color[0], fog.color[1], fog.color[2], fog.color[3]);
        // u_FogParams (4)
        offs += fillVec4(d, offs, fog.params[0], fog.params[1], fog.params[2], fog.params[3]);

        this.culler.update(camera.clipFromWorldMatrix);
        for (let i = 0; i < this.instances.length; i++) {
            if (!this.culler.isVisible(this.instanceBounds, i)) {
                continue;
            }
            const instance = this.instances[i];
            const depth = instance.group.hasTranslucentMaterial ? computeViewSpaceDepthFromWorldSpacePoint(v, instance.worldCenter) : 0;
            instance.group.prepareToRender(renderHelper, instance.modelMatrix, depth, this.maxDepth, instance.mirrored);
        }

        renderHelper.renderInstManager.popTemplate();
    }

    public destroy(device: GfxDevice) {
        for (const mrb of this.mrbRenderers.values()) {
            mrb.destroy(device);
        }
        device.destroyTexture(this.whiteTexture.gfxTexture);
        for (const t of this.textures.values()) {
            device.destroyTexture(t.gfxTexture);
        }
    }
}

class MRBRenderer implements Destroyable {
    public meshes: MeshRenderer[] = [];
    public worldMatrices: Map<number, mat4>;

    constructor(cache: GfxRenderCache, tree: SETDMRBTree, materials: MaterialBuilder, inputLayout: GfxInputLayout) {
        this.worldMatrices = computeWorldMatrices(tree.mrb);
        if (tree.msh === null) {
            return;
        }

        const nodesById = tree.mrb.graph.nodes;
        const skinMatrices = computeSkinnedMeshMatrices(tree.mrb, this.worldMatrices);
        const materialCache = new Map<number, Material>();
        const getMaterial = (shaderId: number): Material => {
            let material = materialCache.get(shaderId);
            if (material === undefined) {
                const shaderNode = getNode(nodesById, shaderId, SETDNodeType.SHADER, SETDNodeType.PS2_SHADER);
                material = shaderNode !== null ? materials.build(shaderNode.data as SETDNodeShader, nodesById) : materials.makeDefault();
                materialCache.set(shaderId, material);
            }
            return material;
        };

        for (const [id, [node]] of nodesById.entries()) {
            const mesh = node.data as SETDNodePS2Mesh;
            if ((node.type !== SETDNodeType.PS2_MESH && node.type !== SETDNodeType.PS2_DEFORMED_MESH) || mesh.visible === 0) {
                continue;
            }
            const cullMode = getCullMode(mesh.cullMode);
            const groups = tree.msh.getMesh(mesh).groups.map((group) => new MeshGroupRenderer(cache, group, getMaterial(group.shaderNode), cullMode, inputLayout));
            this.meshes.push({ worldMatrix: skinMatrices.get(id) ?? this.worldMatrices.get(id) ?? mat4.create(), groups });
        }
    }

    public destroy(device: GfxDevice) {
        for (const mesh of this.meshes) {
            for (const group of mesh.groups) {
                group.destroy(device);
            }
        }
    }
}

class MeshGroupRenderer implements Destroyable {
    private indexBufferDescriptor: GfxIndexBufferDescriptor;
    private vertexBufferDescriptors: GfxVertexBufferDescriptor[];
    private drawCount: number;
    private draws: GroupDraw[];
    public hasTranslucentMaterial: boolean;
    public localBounds: AABB;
    public localCenter = vec3.create();

    constructor(cache: GfxRenderCache, group: SETDMeshGroup, private material: Material, cullMode: GfxCullMode, private inputLayout: GfxInputLayout) {
        this.draws = material.draws.map((draw) => ({
            draw, megaState: { ...draw.megaState, cullMode, frontFace: GfxFrontFaceMode.CCW },
            megaStateMirrored: { ...draw.megaState, cullMode, frontFace: GfxFrontFaceMode.CW },
            sortKey: makeSortKey(draw.layer)
        }));
        this.hasTranslucentMaterial = material.draws.some((draw) => draw.translucent);

        const createBuffer = (usage: GfxBufferUsage, data: ArrayBufferView) =>
            ({ buffer: createBufferFromData(cache.device, usage, GfxBufferFrequencyHint.Static, data.buffer), byteOffset: 0 });
        this.vertexBufferDescriptors = [group.positions, group.colors, group.uvs].map((data) => createBuffer(GfxBufferUsage.Vertex, data));
        this.indexBufferDescriptor = createBuffer(GfxBufferUsage.Index, group.indices);
        this.drawCount = group.indices.length;

        this.localBounds = getBounds(group.positions);
        this.localBounds.centerPoint(this.localCenter);
    }

    public prepareToRender(renderHelper: GfxRenderHelper, modelMatrix: mat4, depth: number, maxDepth: number, mirrored: boolean) {
        for (const g of this.draws) {
            const renderInst = renderHelper.renderInstManager.newRenderInst();
            renderInst.setVertexInput(this.inputLayout, this.vertexBufferDescriptors, this.indexBufferDescriptor);
            renderInst.setDrawCount(this.drawCount);
            renderInst.setSamplerBindingsFromTextureMappings([this.material.textureMapping]);
            renderInst.setMegaStateFlags(mirrored ? g.megaStateMirrored : g.megaState);
            renderInst.sortKey = g.draw.translucent ? setSortKeyDepth(g.sortKey, depth, maxDepth) : g.sortKey;

            let offs = renderInst.allocateUniformBuffer(Shader.ub_DrawParams, 28);
            const d = renderInst.mapUniformBufferF32(Shader.ub_DrawParams);
            // u_Model (4)
            offs += fillMatrix4x4(d, offs, modelMatrix);
            // u_UVRow0 (4)
            offs += fillVec4(d, offs, this.material.uvRow0[0], this.material.uvRow0[1], this.material.uvRow0[2], this.material.uvRow0[3]);
            // u_UVRow1 (4) 
            offs += fillVec4(d, offs, this.material.uvRow1[0], this.material.uvRow1[1], this.material.uvRow1[2], this.material.uvRow1[3]);
            // u_Misc (4)
            offs += fillVec4(d, offs, this.material.textureColorOnly ? 1 : 0, this.material.vertexAlphaOnly ? 1 : 0, g.draw.alphaMin, g.draw.alphaMax);

            renderHelper.renderInstManager.submitRenderInst(renderInst);
        }
    }

    public destroy(device: GfxDevice): void {
        device.destroyBuffer(this.indexBufferDescriptor.buffer);
        for (const d of this.vertexBufferDescriptors) {
            device.destroyBuffer(d.buffer);
        }
    }
}
