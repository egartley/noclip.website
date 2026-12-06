import { GfxDevice, GfxBindingLayoutDescriptor, GfxBufferFrequencyHint, GfxBufferUsage, GfxFormat, GfxVertexBufferFrequency, GfxIndexBufferDescriptor, GfxInputLayout, GfxProgram, GfxVertexBufferDescriptor } from "../gfx/platform/GfxPlatform";
import { GfxRenderHelper } from "../gfx/render/GfxRenderHelper";
import { ViewerRenderInput } from "../viewer";
import { GfxRenderCache } from "../gfx/render/GfxRenderCache";
import { Destroyable } from "../SceneBase";
import { DeviceProgram } from "../Program";
import { GfxShaderLibrary } from "../gfx/helpers/GfxShaderLibrary";
import { createBufferFromData } from "../gfx/helpers/BufferHelpers";
import { SETDMeshGeometry, SETDMeshGroup } from "./bin_msh";
import { fillMatrix4x4 } from "../gfx/helpers/UniformBufferHelpers";
import { SETDNodeType } from "./bin_mrb";
import { SETDMRBTree } from "./scenes";
import { SETDTexture } from "./bin_pxt";

class Shader extends DeviceProgram {
    public static a_Position = 0;
    public static a_Color = 1;
    public static a_UV = 2;
    public static ub_SceneParams = 0;

    public override both = `
precision highp float;

${GfxShaderLibrary.MatrixLibrary}

layout(std140) uniform ub_SceneParams {
    Mat4x4 u_Clip;
};

// uniform sampler2D u_Texture;

varying vec4 v_Color;
varying vec2 v_UV;

#ifdef VERT
layout(location = 0) in vec3 a_Position;
layout(location = 1) in vec4 a_Color;
layout(location = 2) in vec2 a_UV;

void main() {
    v_Color = a_Color;
    gl_Position = UnpackMatrix(u_Clip) * vec4(a_Position, 1.0);
}
#endif

#ifdef FRAG
void main() {
    gl_FragColor = vec4(v_Color.rgb, 1.0);
}
#endif
    `;

    constructor() {
        super();
    }
}

const BINDING_LAYOUTS: GfxBindingLayoutDescriptor[] = [{ numUniformBuffers: 1, numSamplers: 0 }];

export class LevelRenderer implements Destroyable {
    private mrb: MRBRenderer;
    private gfxProgram: GfxProgram;

    constructor(cache: GfxRenderCache, tree: SETDMRBTree, private textures: SETDTexture[]) {
        this.mrb = new MRBRenderer(cache, tree);
        this.gfxProgram = cache.createProgram(new Shader());
    }

    public prepareToRender(device: GfxDevice, renderHelper: GfxRenderHelper, viewerInput: ViewerRenderInput) {
        const template = renderHelper.renderInstManager.pushTemplate();
        template.setGfxProgram(this.gfxProgram);
        template.setBindingLayouts(BINDING_LAYOUTS);
        template.setUniformBuffer(renderHelper.uniformBuffer);

        let offs = template.allocateUniformBuffer(Shader.ub_SceneParams, 16);
        const d = template.mapUniformBufferF32(Shader.ub_SceneParams);
        // u_Clip (16)
        offs += fillMatrix4x4(d, offs, viewerInput.camera.clipFromWorldMatrix);

        this.mrb.prepareToRender(device, renderHelper, viewerInput);

        renderHelper.renderInstManager.popTemplate();
    }

    public destroy(device: GfxDevice) {
        this.mrb.destroy(device);
        for (const t of this.textures) {
            device.destroyTexture(t.gfxTexture);
        }
    }
}

class MRBRenderer implements Destroyable {
    private subMRBs: MRBRenderer[];
    private meshGroups: MeshGroupRenderer[];

    constructor(cache: GfxRenderCache, tree: SETDMRBTree) {
        this.subMRBs = [];
        for (const child of tree.children) {
            this.subMRBs.push(new MRBRenderer(cache, child));
        }

        this.meshGroups = [];
        if (tree.msh) {
            const meshes: SETDMeshGeometry[] = [];
            for (const node of tree.mrb.graph.nodes) {
                switch (node.type) {
                    case SETDNodeType.PS2_MESH:
                    case SETDNodeType.PS2_DEFORMED_MESH:
                        meshes.push(tree.msh.getMesh(node.data));
                        break;
                    default:
                        break;
                }
            }
            for (const mesh of meshes) {
                for (const group of mesh.groups) {
                    this.meshGroups.push(new MeshGroupRenderer(cache, group));
                }
            }
        }
    }

    public prepareToRender(device: GfxDevice, renderHelper: GfxRenderHelper, viewerInput: ViewerRenderInput) {
        for (const subMRB of this.subMRBs) {
            subMRB.prepareToRender(device, renderHelper, viewerInput);
        }
        for (const meshGroup of this.meshGroups) {
            meshGroup.prepareToRender(device, renderHelper, viewerInput);
        }
    }

    public destroy(device: GfxDevice) {
        for (const subMRB of this.subMRBs) {
            subMRB.destroy(device);
        }
        for (const meshGroup of this.meshGroups) {
            meshGroup.destroy(device);
        }
    }
}

class MeshGroupRenderer implements Destroyable {
    protected gfxInputLayout: GfxInputLayout;
    protected indexBufferDescriptor: GfxIndexBufferDescriptor;
    protected vertexBufferDescriptors: GfxVertexBufferDescriptor[];
    private drawCount: number;

    constructor(cache: GfxRenderCache, group: SETDMeshGroup) {
        this.vertexBufferDescriptors = [
            { buffer: createBufferFromData(cache.device, GfxBufferUsage.Vertex, GfxBufferFrequencyHint.Static, group.positions.buffer), byteOffset: 0 },
            { buffer: createBufferFromData(cache.device, GfxBufferUsage.Vertex, GfxBufferFrequencyHint.Static, group.colors.buffer), byteOffset: 0 },
            { buffer: createBufferFromData(cache.device, GfxBufferUsage.Vertex, GfxBufferFrequencyHint.Static, group.uvs.buffer), byteOffset: 0 }
        ];
        this.indexBufferDescriptor = {
            buffer: createBufferFromData(cache.device, GfxBufferUsage.Index, GfxBufferFrequencyHint.Static, group.indices.buffer), byteOffset: 0
        };
        this.gfxInputLayout = cache.createInputLayout({
            vertexAttributeDescriptors: [
                { location: Shader.a_Position, bufferIndex: Shader.a_Position, format: GfxFormat.F32_RGB, bufferByteOffset: 0 },
                { location: Shader.a_Color, bufferIndex: Shader.a_Color, format: GfxFormat.F32_RGBA, bufferByteOffset: 0 },
                { location: Shader.a_UV, bufferIndex: Shader.a_UV, format: GfxFormat.F32_RG, bufferByteOffset: 0 },
            ],
            vertexBufferDescriptors: [
                { byteStride: 12, frequency: GfxVertexBufferFrequency.PerVertex },
                { byteStride: 16, frequency: GfxVertexBufferFrequency.PerVertex },
                { byteStride: 8, frequency: GfxVertexBufferFrequency.PerVertex }
            ],
            indexBufferFormat: GfxFormat.U32_R
        });
        this.drawCount = group.indices.length;
    }

    public prepareToRender(device: GfxDevice, renderHelper: GfxRenderHelper, viewerInput: ViewerRenderInput) {
        const renderInst = renderHelper.renderInstManager.newRenderInst();

        renderInst.setVertexInput(this.gfxInputLayout, this.vertexBufferDescriptors, this.indexBufferDescriptor);
        renderInst.setDrawCount(this.drawCount);

        renderHelper.renderInstManager.submitRenderInst(renderInst);
    }

    public destroy(device: GfxDevice): void {
        device.destroyBuffer(this.indexBufferDescriptor.buffer);
        for (const d of this.vertexBufferDescriptors) {
            device.destroyBuffer(d.buffer);
        }
    }
}
