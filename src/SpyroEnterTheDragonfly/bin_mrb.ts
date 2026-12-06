import { mat4, vec2, vec3, vec4 } from "gl-matrix";
import { SETDParser } from "./bin";
import ArrayBufferSlice from "../ArrayBufferSlice";

export enum SETDNodeType {
    ANIMATION_CURVE = 0x2D5E8C2F,
    TEXTURE = 0xDAD78930,
    PS2_MESH = 0xA26399BF,
    TRANSFORM = 0xE874A7BB,
    FULL_TRANSFORM = 0x441F7009,
    PS2_SHADER = 0x47BA46ED,
    SHADER = 0xF9C0C0DA,
    JOINT = 0x3D4C8DA1,
    STATIC_TRANSFORM = 0x04020AAF,
    RAMP = 0xE0FB6CFE,
    CUSTOM = 0x2A29015D,
    CLIP = 0x07D16200,
    GENERAL_ATTRIBUTES = 0x0251657D,
    PARTICLE_SHAPE = 0x950215C0,
    EMITTER = 0x942B494A,
    GRAPH_LOADER = 0xF89C5D4E,
    COLOR_RAMP = 0x915E23AC,
    ANIMATION_MANAGER = 0x7F9C7B5A,
    LIGHT = 0xF15600A8,
    PS2_DEFORMED_MESH = 0x5488F980,
    PS2_CLUSTER_MESH = 0x8B591FF2,
    CAMERA = 0xB601FDF1,
    FIELD = 0xA2BAC4E7,
    SPECULAR_ENV = 0xBC67F5F6,
    PS2_BLEND_MESH = 0xFB25C98F,
    PS2_BLEND_SHAPE = 0x253DA778,
    COLLISION_MESH = 0xE3007BE4,
    NURBS_CURVE = 0x3BF292A3,
    ENVIRONMENT_FOG = 0x2CD1715D,
    COLLISION_BSP = 0xBF1D6D84,
    PS2_WATER = 0x156F51FD,
    CONSTRAINT = 0x6D4100E0,
    TRIGGER = 0x749CC840,
    PORTAL_CELL = 0x7EFABD64,
    PORTAL = 0xAAA0FB05,
    LIGHT_GROUP = 0x942051C4
}

const enum NodeCustomDataType {
    INT,
    FLOAT,
    STRING
}

const enum NodeCollisionBSPNodeType {
    PLANE,
    POLYGON,
    POLYGON_ARRAY
}

interface Graph {
    activeCamera: string;
    nodeCount: number;
    nodes: SETDNode[];
    linkCount: number;
    links: HierarchyLink[];
    connectionCount: number;
    connections: Connection[];
    crossConnectionCount: number;
    crossConnections: CrossConnection[];
}

interface HierarchyLink {
    parentNodeId: number;
    childNodeId: number;
}

interface Connection {
    inputNodeId: number;
    inputAttributeId: number;
    inputIndex: number;
    outputNodeId: number;
    outputAttributeId: number;
    outputIndex: number;
    attributeType: number;
    conversionFactor: number;
}

interface CrossConnection {
    inputNodeGraph: number;
    outputNodeGraph: number;
    inputNodeId: number;
    outputNodeId: number;
    inputAttributeId: number;
    outputAttributeId: number;
    inputIndex: number;
    outputIndex: number;
    conversionFactor: number;
}

export interface SETDNode {
    type: SETDNodeType;
    data: any;
}

interface NodeBase {
    id: number;
    name: string;
    start: number;
    end: number;
}

interface NodeHierarchyBase extends NodeBase {
    bboxMin: vec3;
    bboxMax: vec3;
    bboxCentroid: vec3;
    bboxRadius: number;
    renderMask: number;
    visible: number;
}

interface NodeTransform extends NodeHierarchyBase {
    translate: vec3;
    rotate: vec3;
    scale: vec3;
    quat: vec4;
    rotateType: number;
    rotateOrder: number;
    inheritsTransform: boolean;
    genShadowMap: boolean;
}

interface NodeFullTransform extends NodeTransform {
    shear: vec3;
    rotatePivot: vec3;
    rotatePivotTranslate: vec3;
    scalePivot: vec3;
    scalePivotTranslate: vec3;
    rotateAxis: vec3;
}

interface NodeStaticTransform extends NodeHierarchyBase {
    matrix: mat4;
}

interface NodeJoint extends NodeTransform {
    rotateOrient: vec4;
    jointOrient: vec4;
    parentScaleInverse: vec3;
    preferredAngle: vec3;
    motionSelector: number;
}

interface NodeShape extends NodeHierarchyBase {
    cullMode: number;
    visibleInReflections: boolean;
    visibleInRefractions: boolean;
    castShadow: boolean;
    getShadow: boolean;
    getShadowType: number;
}

interface NodeParticleShape extends NodeShape {
    renderType: number;
    baseLifeSpan: number;
    randomness: number;
    mass: number;
    isDynamic: boolean;
    perParticle: number;
    collisionType: number;
    maxCollisionObjectCount: number;
    collisionObjectCount: number;
    collisionObjectNodes: number[];
    collisionResilience: number[];
    collisionFriction: number[];
    dynamicsWeight: number;
    conserve: number;
    shaderNode: number;
    levelOfDetail: number;
    colorAccum: boolean;
    useLighting: boolean;
    emissionInWorld: boolean;
    inheritFactor: number;
    lineWidth: number;
    tailFade: number;
    tailSize: number;
    multiCount: number;
    multiRadius: number;
    particleCount: number;
    maxParticleCount: number;
    saveInitialState: boolean;
    colorRamp: NodeParticleShapeRampMapper;
    transparencyRamp: NodeParticleShapeRampMapper;
    widthRamp: NodeParticleShapeRampMapper;
    heightRamp: NodeParticleShapeRampMapper;
    twistRamp: NodeParticleShapeRampMapper;
    positions: vec3[];
    colors: vec4[];
    velocities: vec3[];
    accelerations: vec3[];
    widths: number[];
    heights: number[];
    twists: number[];
    ages: number[];
    ageRates: number[];
    emitterNode: number;
    fieldCount: number;
    fieldNodes: number[];
    springCount: number;
    springPoints0: number[];
    springPoints1: number[];
    springRestLengths: number[];
    springDamping: number;
    springStiffness: number;
    solverOversampling: number;
    hasGoal: boolean;
    goalMeshNode: number;
    goalWeightCount: number;
    goalWeights: number[];
    indexMapCount: number;
    indexMap: number[];
}

interface NodeParticleShapeRampMapper {
    values: number[];
    rampNode: number;
}

interface NodeAnimationCurve extends NodeBase {
    keyData: number;
    meshOffset: number;
    keyTimes: number[];
    keyValues: number[];
    inTanSlope: number[];
    outTanSlope: number[];
    preInfWrap: number;
    postInfWrap: number;
    useCurrentTime: boolean;
}

interface NodeTexture extends NodeBase {
    format: number;
    bpp: number;
    width: number;
    height: number;
    uvOffset: vec2;
    uvScale: vec2;
    uvRotate: number;
    useOffsetScale: boolean;
    animationCycleRate: number;
    animationFrame: number;
    pixelMapCount: number;
    wrapU: boolean;
    wrapV: boolean;
    minFilterMode: number;
    magFilterMode: number;
    mipMapped: boolean;
    refresh: boolean;
    isManaged: boolean;
    isHighlight: boolean;
    pixelMaps: NodeTexturePixelMap[];
}

interface NodeTexturePixelMap {
    name: string;
    width: number;
    height: number;
    qWordCount: number;
    mainMemory: number;
    gsMemory: number;
    mipGifTagOffsets: number[];
    tex0: number[];
    tex1: number[];
    miptbp1: number[];
    miptbp2: number[];
    clamp: number[];
    mipGsOffsets: number[];
    mipLevelCount: number;
    hasPalette: boolean;
    vram: boolean;
}

export interface SETDNodePS2Mesh extends NodeShape {
    primType: number;
    vertexCount: number;
    uvCount: number;
    indexListCount: number;
    meshOffset: number;
    shaderStrips: number[];
    shaderNodes: number[];
}

export interface SETDNodePS2BlendMesh extends NodeShape {
    primType: number;
    shapeAmount: number;
    vertexCount: number;
    uvCount: number;
    indexListCount: number;
    meshOffset: number;
    shaderStrips: number[];
    shaderNodes: number[];
}

interface NodeDeformer extends NodeBase {
    originalMeshNode: number;
    processOrder: number;
    vertexCount: number;
}

interface NodePS2ClusterMesh extends NodeDeformer {
    transformCount: number;
    bindMatrices: mat4[];
    matrix: mat4;
    transformNodes: number[];
}

interface NodePS2BlendShape extends NodeDeformer {
    targetMeshCount: number;
    weights: number[];
}

interface NodeShader extends NodeBase {
    ambientColor: vec4;
    color: vec4;
    specularColor: vec4;
    incandescenceColor: vec4;
    transparency: number;
    reflectivity: number;
    eccentricity: number;
    specularRollOff: number;
    glowIntensity: number;
    refractionIndex: number;
    renderPassCount: number;
    renderPasses: NodeShaderRenderPass[];
    highlightTextureNode: number;
    isReflective: boolean;
    doesReflectLights: boolean;
    doesReflectEnvironment: boolean;
    isRefractive: boolean;
    hasGlow: boolean;
    hasTransparency: boolean;
}

interface NodeShaderRenderPass {
    blendStageCount: number;
    blendStages: NodeShaderRenderPassBlendStage[];
    blendOperation: number;
    pixelWriteMasks: boolean[];
    enableFog: boolean;
    lightPass: boolean;
}

interface NodeShaderRenderPassBlendStage {
    textureNode: number;
    colorOp: NodeShaderRenderPassBlendStageOp;
    alphaOp: NodeShaderRenderPassBlendStageOp;
    uvGenFunction: number;
    uvTransform: mat4;
    constantColor: vec4;
}

interface NodeShaderRenderPassBlendStageOp {
    arg1: number;
    invert1: boolean;
    operation: number;
    arg2: number;
    invert2: boolean;
}

interface NodeRamp extends NodeBase {
    interpolation: number;
    keyCount: number;
    keyTimes: number[];
    keyValues: number[];
}

interface NodeColorRamp extends NodeBase {
    interpolation: number;
    keyCount: number;
    keyTimes: number[];
    keyColors: vec3[];
}

interface NodeCustom extends NodeHierarchyBase {
    count: number;
    data: NodeCustomData[];
}

interface NodeCustomData {
    type: NodeCustomDataType;
    value: any;
}

interface NodeClip extends NodeBase {
    animationCurveData: number;
    animationCurveNodes: number[];
    characterMaps: number[];
    clipStart: number;
    clipEnd: number;
    offsetType: number;
    loop: boolean;
    scale: number;
}

interface NodeGeneralAttributes extends NodeBase {
    occlusionMap: boolean;
    pvs: boolean;
    enableVertexLighting: boolean;
    enableDynamicLighting: boolean;
    enableShadowMapping: boolean;
    viewerResolutionX: number;
    viewerResolutionY: number;
}

interface NodeEmitter extends NodeTransform {
    type: number;
    rate: number;
    direction: vec3;
    minDistance: number;
    maxDistance: number;
    spread: number;
    speed: number;
    speedRandom: number;
    color: vec4;
    size: number;
    lifeSpan: number;
    particleShapeNode: number;
    emissionObjectNode: number;
}

interface NodeLight extends NodeShape {
    type: number;
    color: vec4;
    intensity: number;
    falloffType: number;
    spotConeAngle: number;
    spotPenumbraAngle: number;
    spotFalloff: number;
    hasProjectionTexture: boolean;
    projectionTextureNode: number;
    hasGlow: boolean;
    glowTextureNode: number;
    hasFog: boolean;
    fogTextureNode: number;
    fogRadius: number;
    fogIntensity: number;
    fogFalloff: number;
    shadowColor: vec4;
    maxLinkedNodes: number;
    linkedNodeCount: number;
    linkedNodes: number[];
    enabled: boolean;
}

interface NodeLightGroup extends NodeHierarchyBase {
    color: vec4;
    intensity: number;
    delay: number;
    enabled: boolean;
}

interface NodeEnvironmentFog extends NodeTransform {
    color: vec4;
    saturation: number;
    near: number;
    far: number;
}

interface NodeSpecularEnv extends NodeTransform {
    shaderCount: number;
    shaderNodes: number[];
    highlightTextureNodes: number[];
    isDefault: boolean;
}

export interface SETDNodeGraphLoader extends NodeBase {
    filename: string;
}

interface NodeTrigger extends NodeHierarchyBase {
    state: boolean;
    type: number;
    onValue: number;
    offValue: number;
    transitionInterval: number;
    animationManagerNode: number;
    onClipNode: number;
    offClipNode: number;
    upTriggerNode: number;
    downTriggerNode: number;
    soundOn: number;
    soundOff: number;
    activationDistance: number;
}

interface NodePortal extends NodeBase {
    open: boolean;
    cellANode: number;
    cellBNode: number;
    polygonCount: number;
    polygons: vec3[];
}

interface NodePortalCell extends NodeHierarchyBase {
    portalCount: number;
    portalNodes: number[];
}

interface NodeAnimationManager extends NodeBase {
    clipCount: number;
    outputCount: number;
    clipNodes: number[];
    activeClips: boolean[];
    clipPriorities: number[];
    connectedNodeIds: number[];
    connectedAttributeIds: number[];
    defaultOutputs: number[];
}

interface NodeCamera extends NodeHierarchyBase {
    horizontalFov: number;
    verticalFov: number;
    aspectRatio: number;
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    zNear: number;
    zFar: number;
    filterTextureNode: number;
}

interface NodeField extends NodeTransform {
    type: number;
    magnitude: number;
    attenuation: number;
    direction: vec3;
    speed: number;
    inherit: number;
    spread: number;
    minDistance: number;
    maxDistance: number;
    frequency: number;
    phase: number;
    typeValue: number;
    useAttenuation: boolean;
    useDirection: boolean;
    useSpeed: boolean;
    useInherit: boolean;
    useSpread: boolean;
    useMinDistance: boolean;
    useMaxDistance: boolean;
    useFrequency: boolean;
    usePhase: boolean;
    inheritVelocity: boolean;
    inheritRotation: boolean;
    useComponentOnly: boolean;
}

interface NodeCollisionMesh extends NodeHierarchyBase {
    enabled: boolean;
    vertexCount: number;
    faceCount: number;
    vertices: vec3[];
    normals: vec3[];
    indices: number[];
}

interface NodeCollisionBSP extends NodeHierarchyBase {
    enabled: boolean;
    root: NodeCollisionBSPNode;
}

interface NodeCollisionBSPNode {
    type: NodeCollisionBSPNodeType;
    planeNormal: vec3;
    planeConstant: number;
    children: NodeCollisionBSPChild[];
    polygonCount: number;
    polygons: NodeCollisionPolygon[];
}

interface NodeCollisionBSPChild {
    direction: number;
    node: NodeCollisionBSPNode;
}

interface NodeCollisionPolygon {
    id: number;
    vertexCount: number;
    vertices: vec3[];
}

interface NodeNurbsCurve extends NodeHierarchyBase {
    form: number;
    knotCount: number;
    knots: number[];
    controlPointCount: number;
    controlPoints: vec3[];
    degree: number;
    rational: boolean;
}

interface NodePS2Water extends NodeShape {
    ripplesElevationCoef: number;
    dampingFactor: number;
    speedFactor: number;
    density: number;
    clusterSize: number;
    uvScale: number;
    origin: vec3;
    clusterMapSizeX: number;
    clusterMapSizeY: number;
    distanceCoef: number;
    maxViewDistance: number;
    lodHoldTime: number;
    clusterCount: number;
    clusters: NodePS2WaterCluster[];
    indexListCount: number;
    shaderNodes: number[];
}

interface NodePS2WaterCluster {
    index: number;
    origin: vec3;
    hasObstacles: boolean;
    aquaBitMap: number[];
}

interface NodeConstraint extends NodeTransform {
    type: number;
    constrainedTransformNode: number;
    targetCount: number;
    targetNodes: number[];
    targetWeights: number[];
    worldUpType: number;
    worldUpObjectNode: number;
    aimVector: vec3;
    upVector: vec3;
    worldUpVector: vec3;
    offset: vec3;
    offsetPolarity: number;
}

class NodeParser {
    static getBase(p: SETDParser): NodeBase {
        const id = p.getU32();
        const name = p.getAlignedString();
        const start = p.getFloat();
        const end = p.getFloat();
        return { id, name, start, end };
    }

    static getHierarchyBase(p: SETDParser): NodeHierarchyBase {
        const base = this.getBase(p);
        const bboxMin = p.getVec3();
        const bboxMax = p.getVec3();
        const bboxCentroid = p.getVec3();
        const bboxRadius = p.getFloat();
        const renderMask = p.getU32();
        const visible = p.getU32();
        return { ...base, bboxMin, bboxMax, bboxCentroid, bboxRadius, renderMask, visible };
    }

    static getShape(p: SETDParser): NodeShape {
        const hierarchyBase = this.getHierarchyBase(p);
        const cullMode = p.getS32();
        const visibleInReflections = p.getBoolean();
        const visibleInRefractions = p.getBoolean();
        const castShadow = p.getBoolean();
        const getShadow = p.getBoolean();
        const getShadowType = p.getS32();
        return { ...hierarchyBase, cullMode, visibleInReflections, visibleInRefractions, castShadow, getShadow, getShadowType };
    }

    static getAnimationCurve(p: SETDParser): NodeAnimationCurve {
        const base = this.getBase(p);
        const keyData = p.getU32();
        const keyCount = keyData & 0xFFFF;
        const valuesOnly = keyData & 0x10000;
        const external = keyData & 0x20000;
        let meshOffset = 0;
        let keyTimes = [];
        let keyValues = [];
        let inTanSlope = [];
        let outTanSlope = [];
        if (external) {
            meshOffset = p.getU32();
        } else {
            if (!valuesOnly) {
                keyTimes = Array(keyCount);
                for (let i = 0; i < keyCount; i++) {
                    keyTimes[i] = p.getFloat();
                }
            }
            keyValues = Array(keyCount);
            for (let i = 0; i < keyCount; i++) {
                keyValues[i] = p.getFloat();
            }
            if (!valuesOnly) {
                inTanSlope = Array(keyCount);
                for (let i = 0; i < keyCount; i++) {
                    inTanSlope[i] = p.getFloat();
                }
                outTanSlope = Array(keyCount);
                for (let i = 0; i < keyCount; i++) {
                    outTanSlope[i] = p.getFloat();
                }
            }
        }
        const preInfWrap = p.getS32();
        const postInfWrap = p.getS32();
        const useCurrentTime = p.getBoolean();
        return { ...base, keyData, meshOffset, keyTimes, keyValues, inTanSlope, outTanSlope, preInfWrap, postInfWrap, useCurrentTime };
    }

    static getTexture(p: SETDParser): NodeTexture {
        const base = this.getBase(p);
        const format = p.getS32();
        const bpp = p.getU32();
        const width = p.getS32();
        const height = p.getS32();
        const uvOffset = p.getVec2();
        const uvScale = p.getVec2();
        const uvRotate = p.getFloat();
        const useOffsetScale = p.getBoolean();
        const animationCycleRate = p.getFloat();
        const animationFrame = p.getS32();
        const pixelMapCount = p.getS32();
        const wrapU = p.getBoolean();
        const wrapV = p.getBoolean();
        const minFilterMode = p.getS32();
        const magFilterMode = p.getS32();
        const mipMapped = p.getBoolean();
        const refresh = p.getBoolean();
        const isManaged = p.getBoolean();
        const isHighlight = p.getBoolean();
        const pixelMaps: NodeTexturePixelMap[] = Array(pixelMapCount);
        for (let i = 0; i < pixelMapCount; i++) {
            pixelMaps[i] = {
                name: p.getAlignedString(),
                width: p.getU16(),
                height: p.getU16(),
                qWordCount: p.getU16(),
                mainMemory: p.getU32(),
                gsMemory: p.getU16(),
                mipGifTagOffsets: [p.getU32(), p.getU32(), p.getU32(), p.getU32(), p.getU32(), p.getU32(), p.getU32()],
                tex0: [p.getU16(), p.getU16(), p.getU16(), p.getU16()],
                tex1: [p.getU16(), p.getU16(), p.getU16(), p.getU16()],
                miptbp1: [p.getU16(), p.getU16(), p.getU16(), p.getU16()],
                miptbp2: [p.getU16(), p.getU16(), p.getU16(), p.getU16()],
                clamp: [p.getU16(), p.getU16(), p.getU16(), p.getU16()],
                mipGsOffsets: [p.getU16(), p.getU16(), p.getU16(), p.getU16(), p.getU16(), p.getU16(), p.getU16()],
                mipLevelCount: p.getByte(),
                hasPalette: p.getBoolean(),
                vram: p.getBoolean()
            };
        }
        return {
            ...base, format, bpp, width, height, uvOffset, uvScale, uvRotate, useOffsetScale, animationCycleRate, animationFrame,
            pixelMapCount, wrapU, wrapV, minFilterMode, magFilterMode, mipMapped, refresh, isManaged, isHighlight, pixelMaps
        };
    }

    static getPS2Mesh(p: SETDParser): SETDNodePS2Mesh {
        const shape = this.getShape(p);
        const primType = p.getS32();
        const vertexCount = p.getS32();
        const uvCount = p.getS32();
        const indexListCount = p.getS32();
        const meshOffset = p.getS32();
        const shaderStrips = Array(indexListCount);
        for (let i = 0; i < indexListCount; i++) {
            shaderStrips[i] = p.getS32();
        }
        const shaderNodes = Array(indexListCount);
        for (let i = 0; i < indexListCount; i++) {
            shaderNodes[i] = p.getU32();
        }
        return { ...shape, primType, vertexCount, uvCount, indexListCount, meshOffset, shaderStrips, shaderNodes };
    }

    static getTransform(p: SETDParser): NodeTransform {
        const hierarchyBase = this.getHierarchyBase(p);
        const translate = p.getVec3();
        const rotate = p.getVec3();
        const scale = p.getVec3();
        const quat = p.getVec4();
        const rotateType = p.getS32();
        const rotateOrder = p.getS32();
        const inheritsTransform = p.getBoolean();
        const genShadowMap = p.getBoolean();
        return { ...hierarchyBase, translate, rotate, scale, quat, rotateType, rotateOrder, inheritsTransform, genShadowMap };
    }

    static getFullTransform(p: SETDParser): NodeFullTransform {
        const transform = this.getTransform(p);
        const shear = p.getVec3();
        const rotatePivot = p.getVec3();
        const rotatePivotTranslate = p.getVec3();
        const scalePivot = p.getVec3();
        const scalePivotTranslate = p.getVec3();
        const rotateAxis = p.getVec3();
        return { ...transform, shear, rotatePivot, rotatePivotTranslate, scalePivot, scalePivotTranslate, rotateAxis };
    }

    static getStaticTransform(p: SETDParser): NodeStaticTransform {
        const hierarchyBase = this.getHierarchyBase(p);
        const matrix = p.getMat4();
        return { ...hierarchyBase, matrix };
    }

    static getShader(p: SETDParser): NodeShader {
        const base = this.getBase(p);
        const ambientColor = p.getVec4();
        const color = p.getVec4();
        const specularColor = p.getVec4();
        const incandescenceColor = p.getVec4();
        const transparency = p.getFloat();
        const reflectivity = p.getFloat();
        const eccentricity = p.getFloat();
        const specularRollOff = p.getFloat();
        const glowIntensity = p.getFloat();
        const refractionIndex = p.getFloat();
        const renderPassCount = p.getS32();
        const renderPasses: NodeShaderRenderPass[] = Array(renderPassCount);
        const blendOp = () => {
            return {
                arg1: p.getS32(),
                invert1: p.getBoolean(),
                operation: p.getS32(),
                arg2: p.getS32(),
                invert2: p.getBoolean()
            };
        };
        for (let i = 0; i < renderPassCount; i++) {
            const blendStageCount = p.getS32();
            const blendStages: NodeShaderRenderPassBlendStage[] = Array(blendStageCount);
            for (let j = 0; j < blendStageCount; j++) {
                const textureNode = p.getU32();
                const colorOp = blendOp();
                const alphaOp = blendOp();
                const uvGenFunction = p.getS32();
                const uvTransform = p.getMat4();
                const constantColor = p.getVec4();
                blendStages[j] = { textureNode, colorOp, alphaOp, uvGenFunction, uvTransform, constantColor };
            }
            const blendOperation = p.getS32();
            const pixelWriteMasks = [p.getBoolean(), p.getBoolean(), p.getBoolean(), p.getBoolean()];
            const enableFog = p.getBoolean();
            const lightPass = p.getBoolean();
            renderPasses[i] = { blendStageCount, blendStages, blendOperation, pixelWriteMasks, enableFog, lightPass };
        }
        const highlightTextureNode = p.getU32();
        const isReflective = p.getBoolean();
        const doesReflectLights = p.getBoolean();
        const doesReflectEnvironment = p.getBoolean();
        const isRefractive = p.getBoolean();
        const hasGlow = p.getBoolean();
        const hasTransparency = p.getBoolean();
        return {
            ...base,
            ambientColor, color, specularColor, incandescenceColor, transparency, reflectivity, eccentricity, specularRollOff,
            glowIntensity, refractionIndex, renderPassCount, renderPasses, highlightTextureNode, isReflective, doesReflectLights,
            doesReflectEnvironment, isRefractive, hasGlow, hasTransparency
        };
    }

    static getJoint(p: SETDParser): NodeJoint {
        const transform = this.getTransform(p);
        const rotateOrient = p.getVec4();
        const jointOrient = p.getVec4();
        const parentScaleInverse = p.getVec3();
        const preferredAngle = p.getVec3();
        const motionSelector = p.getFloat();
        return { ...transform, rotateOrient, jointOrient, parentScaleInverse, preferredAngle, motionSelector };
    }

    static getRamp(p: SETDParser, color: boolean): NodeRamp | NodeColorRamp {
        const base = this.getBase(p);
        const interpolation = p.getS32();
        const keyCount = p.getS32();
        const keyTimes: number[] = Array(keyCount);
        for (let i = 0; i < keyCount; i++) {
            keyTimes[i] = p.getFloat();
        }
        let keyValues: number[];
        let keyColors: vec3[];
        if (!color) {
            keyValues = Array(keyCount);
            for (let i = 0; i < keyCount; i++) {
                keyValues[i] = p.getFloat();
            }
            return { ...base, interpolation, keyCount, keyTimes, keyValues };
        } else {
            keyColors = Array(keyCount);
            for (let i = 0; i < keyCount; i++) {
                keyColors[i] = p.getVec3();
            }
            return { ...base, interpolation, keyCount, keyTimes, keyColors };
        }
    }

    static getCustom(p: SETDParser): NodeCustom {
        const hierarchyBase = this.getHierarchyBase(p);
        const count = p.getU32();
        const data: NodeCustomData[] = Array(count);
        for (let i = 0; i < count; i++) {
            const type = p.getU32();
            let value;
            switch (type as NodeCustomDataType) {
                case NodeCustomDataType.INT:
                    value = p.getS32();
                    break;
                case NodeCustomDataType.FLOAT:
                    value = p.getFloat();
                    break;
                case NodeCustomDataType.STRING:
                    value = p.getAlignedString();
                    break;
            }
            data[i] = { type, value };
        }
        return { ...hierarchyBase, count, data };
    }

    static getClip(p: SETDParser): NodeClip {
        const base = this.getBase(p);
        const animationCurveData = p.getU32();
        const curveCount = animationCurveData & 0xFFFF;
        const animationCurveNodes: number[] = Array(curveCount);
        for (let i = 0; i < curveCount; i++) {
            animationCurveNodes[i] = p.getU32();
        }
        const characterMaps: number[] = Array(curveCount);
        for (let i = 0; i < curveCount; i++) {
            characterMaps[i] = p.getS32();
        }
        const clipStart = p.getFloat();
        const clipEnd = p.getFloat();
        const offsetType = p.getS32();
        const loop = p.getBoolean();
        const scale = p.getFloat();
        return { ...base, animationCurveData, animationCurveNodes, characterMaps, clipStart, clipEnd, offsetType, loop, scale };
    }

    static getGeneralAttributes(p: SETDParser): NodeGeneralAttributes {
        const base = this.getBase(p);
        const occlusionMap = p.getBoolean();
        const pvs = p.getBoolean();
        const enableVertexLighting = p.getBoolean();
        const enableDynamicLighting = p.getBoolean();
        const enableShadowMapping = p.getBoolean();
        const viewerResolutionX = p.getU16();
        const viewerResolutionY = p.getU16();
        return { ...base, occlusionMap, pvs, enableVertexLighting, enableDynamicLighting, enableShadowMapping, viewerResolutionX, viewerResolutionY };
    }

    static getEmitter(p: SETDParser): NodeEmitter {
        const transform = this.getTransform(p);
        const type = p.getS32();
        const rate = p.getFloat();
        const direction = p.getVec3();
        const minDistance = p.getFloat();
        const maxDistance = p.getFloat();
        const spread = p.getFloat();
        const speed = p.getFloat();
        const speedRandom = p.getFloat();
        const color = p.getVec4();
        const size = p.getFloat();
        const lifeSpan = p.getFloat();
        const particleShapeNode = p.getU32();
        const emissionObjectNode = p.getU32();
        return { ...transform, type, rate, direction, minDistance, maxDistance, spread, speed, speedRandom, color, size, lifeSpan, particleShapeNode, emissionObjectNode };
    }

    static getLight(p: SETDParser): NodeLight {
        const shape = this.getShape(p);
        const type = p.getS32();
        const color = p.getVec4();
        const intensity = p.getFloat();
        const falloffType = p.getS32();
        const spotConeAngle = p.getFloat();
        const spotPenumbraAngle = p.getFloat();
        const spotFalloff = p.getFloat();
        const hasProjectionTexture = p.getBoolean();
        const projectionTextureNode = p.getU32();
        const hasGlow = p.getBoolean();
        const glowTextureNode = p.getU32();
        const hasFog = p.getBoolean();
        const fogTextureNode = p.getU32();
        const fogRadius = p.getFloat();
        const fogIntensity = p.getFloat();
        const fogFalloff = p.getS32();
        const shadowColor = p.getVec4();
        const maxLinkedNodes = p.getS32();
        const linkedNodeCount = p.getS32();
        const linkedNodes: number[] = Array(linkedNodeCount);
        for (let i = 0; i < linkedNodeCount; i++) {
            linkedNodes[i] = p.getU32();
        }
        const enabled = p.getBoolean();
        return {
            ...shape,
            type, color, intensity, falloffType, spotConeAngle, spotPenumbraAngle, spotFalloff, hasProjectionTexture, projectionTextureNode,
            hasGlow, glowTextureNode, hasFog, fogTextureNode, fogRadius, fogIntensity, fogFalloff, shadowColor, maxLinkedNodes, linkedNodeCount,
            linkedNodes, enabled
        };
    }

    static getPS2BlendMesh(p: SETDParser): SETDNodePS2BlendMesh {
        const shape = this.getShape(p);
        const primType = p.getS32();
        const shapeAmount = p.getU32();
        const vertexCount = p.getS32();
        const uvCount = p.getS32();
        const indexListCount = p.getS32();
        const meshOffset = p.getS32();
        const shaderStrips = Array(indexListCount);
        for (let i = 0; i < indexListCount; i++) {
            shaderStrips[i] = p.getS32();
        }
        const shaderNodes = Array(indexListCount);
        for (let i = 0; i < indexListCount; i++) {
            shaderNodes[i] = p.getU32();
        }
        return { ...shape, primType, shapeAmount, vertexCount, uvCount, indexListCount, meshOffset, shaderStrips, shaderNodes };
    }

    static getDeformer(p: SETDParser): NodeDeformer {
        const base = this.getBase(p);
        const originalMeshNode = p.getU32();
        const processOrder = p.getU16();
        const vertexCount = p.getU32();
        return { ...base, originalMeshNode, processOrder, vertexCount };
    }

    static getPS2ClusterMesh(p: SETDParser): NodePS2ClusterMesh {
        const deformer = this.getDeformer(p);
        const transformCount = p.getS32();
        const bindMatrices: mat4[] = Array(transformCount);
        for (let i = 0; i < transformCount; i++) {
            bindMatrices[i] = p.getMat4();
        }
        const matrix = p.getMat4();
        const transformNodes: number[] = Array(transformCount);
        for (let i = 0; i < transformCount; i++) {
            transformNodes[i] = p.getU32();
        }
        return { ...deformer, transformCount, bindMatrices, matrix, transformNodes };
    }

    static getPS2BlendShape(p: SETDParser): NodePS2BlendShape {
        const deformer = this.getDeformer(p);
        const targetMeshCount = p.getS32();
        const weights: number[] = Array(targetMeshCount);
        for (let i = 0; i < targetMeshCount; i++) {
            weights[i] = p.getFloat();
        }
        return { ...deformer, targetMeshCount, weights };
    }

    static getParticleShape(p: SETDParser): NodeParticleShape {
        const shape = this.getShape(p);
        const rampMapper = (valueCount: number) => {
            const values: number[] = Array(valueCount);
            for (let i = 0; i < valueCount; i++) {
                values[i] = p.getFloat();
            }
            return { values, rampNode: p.getU32() };
        };
        const renderType = p.getS32();
        const baseLifeSpan = p.getFloat();
        const randomness = p.getFloat();
        const mass = p.getFloat();
        const isDynamic = p.getBoolean();
        const perParticle = p.getU32();
        const collisionType = p.getS32();
        const maxCollisionObjectCount = p.getU32();
        const collisionObjectCount = p.getU32();
        const collisionObjectNodes: number[] = Array(collisionObjectCount);
        for (let i = 0; i < collisionObjectCount; i++) {
            collisionObjectNodes[i] = p.getU32();
        }
        const collisionResilience: number[] = Array(collisionObjectCount);
        for (let i = 0; i < collisionObjectCount; i++) {
            collisionResilience[i] = p.getFloat();
        }
        const collisionFriction: number[] = Array(collisionObjectCount);
        for (let i = 0; i < collisionObjectCount; i++) {
            collisionFriction[i] = p.getFloat();
        }
        const dynamicsWeight = p.getFloat();
        const conserve = p.getFloat();
        const shaderNode = p.getU32();
        const levelOfDetail = p.getFloat();
        const colorAccum = p.getBoolean();
        const useLighting = p.getBoolean();
        const emissionInWorld = p.getBoolean();
        const inheritFactor = p.getFloat();
        const lineWidth = p.getFloat();
        const tailFade = p.getFloat();
        const tailSize = p.getFloat();
        const multiCount = p.getU32();
        const multiRadius = p.getFloat();
        const particleCount = p.getU32();
        const maxParticleCount = p.getU32();
        const saveInitialState = p.getBoolean();
        const colorRamp = rampMapper(3);
        const transparencyRamp = rampMapper(2);
        const widthRamp = rampMapper(2);
        const heightRamp = rampMapper(2);
        const twistRamp = rampMapper(2);
        const positions: vec3[] = Array(particleCount);
        for (let i = 0; i < particleCount; i++) {
            positions[i] = p.getVec3();
        }
        let colors: vec4[] = [];
        if (perParticle & 1) {
            colors = Array(particleCount);
            for (let i = 0; i < particleCount; i++) {
                colors[i] = p.getVec4();
            }
        }
        const velocities: vec3[] = Array(particleCount);
        for (let i = 0; i < particleCount; i++) {
            velocities[i] = p.getVec3();
        }
        const accelerations: vec3[] = Array(particleCount);
        for (let i = 0; i < particleCount; i++) {
            accelerations[i] = p.getVec3();
        }
        let widths: number[] = [];
        if (perParticle & 2) {
            widths = Array(particleCount);
            for (let i = 0; i < particleCount; i++) {
                widths[i] = p.getFloat();
            }
        }
        let heights: number[] = [];
        if (perParticle & 4) {
            heights = Array(particleCount);
            for (let i = 0; i < particleCount; i++) {
                heights[i] = p.getFloat();
            }
        }
        let twists: number[] = [];
        if (perParticle & 8) {
            twists = Array(particleCount);
            for (let i = 0; i < particleCount; i++) {
                twists[i] = p.getFloat();
            }
        }
        const ages: number[] = Array(particleCount);
        for (let i = 0; i < particleCount; i++) {
            ages[i] = p.getFloat();
        }
        const ageRates: number[] = Array(particleCount);
        for (let i = 0; i < particleCount; i++) {
            ageRates[i] = p.getFloat();
        }
        const emitterNode = p.getU32();
        const fieldCount = p.getU32();
        const fieldNodes: number[] = Array(fieldCount);
        for (let i = 0; i < fieldCount; i++) {
            fieldNodes[i] = p.getU32();
        }
        const springCount = p.getU32();
        const springPoints0: number[] = Array(springCount);
        for (let i = 0; i < springCount; i++) {
            springPoints0[i] = p.getS32();
        }
        const springPoints1: number[] = Array(springCount);
        for (let i = 0; i < springCount; i++) {
            springPoints1[i] = p.getS32();
        }
        const springRestLengths: number[] = Array(springCount);
        for (let i = 0; i < springCount; i++) {
            springRestLengths[i] = p.getFloat();
        }
        const springDamping = p.getFloat();
        const springStiffness = p.getFloat();
        const solverOversampling = p.getS32();
        const hasGoal = p.getBoolean();
        let goalMeshNode = 0;
        let goalWeightCount = 0;
        let goalWeights: number[] = [];
        let indexMapCount = 0;
        let indexMap: number[] = [];
        if (hasGoal) {
            goalMeshNode = p.getU32();
            goalWeightCount = p.getU32();
            goalWeights = Array(goalWeightCount);
            for (let i = 0; i < goalWeightCount; i++) {
                goalWeights[i] = p.getFloat();
            }
            indexMapCount = p.getU32();
            indexMap = Array(indexMapCount);
            for (let i = 0; i < indexMapCount; i++) {
                indexMap[i] = p.getU16();
            }
        }
        return {
            ...shape,
            renderType, baseLifeSpan, randomness, mass, isDynamic, perParticle, collisionType, maxCollisionObjectCount, collisionObjectCount,
            collisionObjectNodes, collisionResilience, collisionFriction, dynamicsWeight, conserve, shaderNode, levelOfDetail, colorAccum,
            useLighting, emissionInWorld, inheritFactor, lineWidth, tailFade, tailSize, multiCount, multiRadius, particleCount, maxParticleCount,
            saveInitialState, colorRamp, transparencyRamp, widthRamp, heightRamp, twistRamp, positions, colors, velocities, accelerations,
            widths, heights, twists, ages, ageRates, emitterNode, fieldCount, fieldNodes, springCount, springPoints0, springPoints1,
            springRestLengths, springDamping, springStiffness, solverOversampling, hasGoal, goalMeshNode, goalWeightCount, goalWeights,
            indexMapCount, indexMap
        };
    }

    static getGraphLoader(p: SETDParser): SETDNodeGraphLoader {
        const base = this.getBase(p);
        const filename = p.getAlignedString();
        return { ...base, filename };
    }

    static getAnimationManager(p: SETDParser): NodeAnimationManager {
        const base = this.getBase(p);
        const clipCount = p.getS32();
        const outputCount = p.getS32();
        const clipNodes: number[] = Array(clipCount);
        for (let i = 0; i < clipCount; i++) {
            clipNodes[i] = p.getU32();
        }
        const activeClips: boolean[] = Array(clipCount);
        for (let i = 0; i < clipCount; i++) {
            activeClips[i] = p.getBoolean();
        }
        const clipPriorities: number[] = Array(clipCount);
        for (let i = 0; i < clipCount; i++) {
            clipPriorities[i] = p.getS16();
        }
        const connectedNodeIds: number[] = Array(outputCount);
        for (let i = 0; i < outputCount; i++) {
            connectedNodeIds[i] = p.getU32();
        }
        const connectedAttributeIds: number[] = Array(outputCount);
        for (let i = 0; i < outputCount; i++) {
            connectedAttributeIds[i] = p.getU32();
        }
        const defaultOutputs: number[] = Array(outputCount);
        for (let i = 0; i < outputCount; i++) {
            defaultOutputs[i] = p.getFloat();
        }
        return { ...base, clipCount, outputCount, clipNodes, activeClips, clipPriorities, connectedNodeIds, connectedAttributeIds, defaultOutputs };
    }

    static getCamera(p: SETDParser): NodeCamera {
        const hierarchyBase = this.getHierarchyBase(p);
        const horizontalFov = p.getFloat();
        const verticalFov = p.getFloat();
        const aspectRatio = p.getFloat();
        const xMin = p.getFloat();
        const xMax = p.getFloat();
        const yMin = p.getFloat();
        const yMax = p.getFloat();
        const zNear = p.getFloat();
        const zFar = p.getFloat();
        const filterTextureNode = p.getU32();
        return { ...hierarchyBase, horizontalFov, verticalFov, aspectRatio, xMin, xMax, yMin, yMax, zNear, zFar, filterTextureNode };
    }

    static getField(p: SETDParser): NodeField {
        const transform = this.getTransform(p);
        const type = p.getS32();
        const magnitude = p.getFloat();
        const attenuation = p.getFloat();
        const direction = p.getVec3();
        const speed = p.getFloat();
        const inherit = p.getFloat();
        const spread = p.getFloat();
        const minDistance = p.getFloat();
        const maxDistance = p.getFloat();
        const frequency = p.getFloat();
        const phase = p.getFloat();
        const typeValue = p.getFloat();
        const useAttenuation = p.getBoolean();
        const useDirection = p.getBoolean();
        const useSpeed = p.getBoolean();
        const useInherit = p.getBoolean();
        const useSpread = p.getBoolean();
        const useMinDistance = p.getBoolean();
        const useMaxDistance = p.getBoolean();
        const useFrequency = p.getBoolean();
        const usePhase = p.getBoolean();
        const inheritVelocity = p.getBoolean();
        const inheritRotation = p.getBoolean();
        const useComponentOnly = p.getBoolean();
        return {
            ...transform,
            type, magnitude, attenuation, direction, speed, inherit, spread, minDistance, maxDistance, frequency, phase, typeValue,
            useAttenuation, useDirection, useSpeed, useInherit, useSpread, useMinDistance, useMaxDistance, useFrequency, usePhase,
            inheritVelocity, inheritRotation, useComponentOnly
        };
    }

    static getSpecularEnv(p: SETDParser): NodeSpecularEnv {
        const transform = this.getTransform(p);
        const shaderCount = p.getS32();
        const shaderNodes: number[] = Array(shaderCount);
        for (let i = 0; i < shaderCount; i++) {
            shaderNodes[i] = p.getU32();
        }
        const highlightTextureNodes: number[] = Array(shaderCount);
        for (let i = 0; i < shaderCount; i++) {
            highlightTextureNodes[i] = p.getU32();
        }
        const isDefault = p.getBoolean();
        return { ...transform, shaderCount, shaderNodes, highlightTextureNodes, isDefault };
    }

    static getCollisionMesh(p: SETDParser): NodeCollisionMesh {
        const hierarchyBase = this.getHierarchyBase(p);
        const enabled = p.getBoolean();
        const vertexCount = p.getS32();
        const faceCount = p.getS32();
        const vertices: vec3[] = Array(vertexCount);
        for (let i = 0; i < vertexCount; i++) {
            vertices[i] = p.getVec3();
        }
        const normals: vec3[] = Array(faceCount);
        for (let i = 0; i < faceCount; i++) {
            normals[i] = p.getVec3();
        }
        const indices: number[] = Array(faceCount * 3);
        for (let i = 0; i < faceCount * 3; i++) {
            indices[i] = p.getU16();
        }
        return { ...hierarchyBase, enabled, vertexCount, faceCount, vertices, normals, indices };
    }

    static getNurbsCurve(p: SETDParser): NodeNurbsCurve {
        const hierarchyBase = this.getHierarchyBase(p);
        const form = p.getS32();
        const knotCount = p.getS32();
        const knots: number[] = Array(knotCount);
        for (let i = 0; i < knotCount; i++) {
            knots[i] = p.getFloat();
        }
        const controlPointCount = p.getS32();
        const controlPoints: vec3[] = Array(controlPointCount);
        for (let i = 0; i < controlPointCount; i++) {
            controlPoints[i] = p.getVec3();
        }
        const degree = p.getS32();
        const rational = p.getBoolean();
        return { ...hierarchyBase, form, knotCount, knots, controlPointCount, controlPoints, degree, rational };
    }

    static getEnvironmentFog(p: SETDParser): NodeEnvironmentFog {
        const transform = this.getTransform(p);
        const color = p.getVec4();
        const saturation = p.getFloat();
        const near = p.getFloat();
        const far = p.getFloat();
        return { ...transform, color, saturation, near, far };
    }

    static getCollisionPolygon(p: SETDParser): NodeCollisionPolygon {
        const id = p.getU32();
        const vertexCount = p.getU32();
        const vertices: vec3[] = Array(vertexCount);
        for (let i = 0; i < vertexCount; i++) {
            vertices[i] = p.getVec3();
        }
        return { id, vertexCount, vertices };
    }

    static getCollisionBSPNode(p: SETDParser): NodeCollisionBSPNode {
        const type = p.getS32();
        let planeNormal = vec3.create();
        let planeConstant = 0;
        const children: NodeCollisionBSPChild[] = [];
        let polygonCount = 0;
        let polygons: NodeCollisionPolygon[] = [];
        switch (type as NodeCollisionBSPNodeType) {
            case NodeCollisionBSPNodeType.PLANE:
                planeNormal = p.getVec3();
                planeConstant = p.getFloat();
                for (let direction = p.getS32(); direction !== 3; direction = p.getS32()) {
                    children.push({ direction, node: this.getCollisionBSPNode(p) });
                }
                break;
            case NodeCollisionBSPNodeType.POLYGON:
                polygonCount = 1;
                polygons = [this.getCollisionPolygon(p)];
                break;
            case NodeCollisionBSPNodeType.POLYGON_ARRAY:
                polygonCount = p.getU32();
                polygons = Array(polygonCount);
                for (let i = 0; i < polygonCount; i++) {
                    polygons[i] = this.getCollisionPolygon(p);
                }
                break;
            default:
                throw new Error(`Unknown collision BSP node type: ${type}`);
        }
        return { type, planeNormal, planeConstant, children, polygonCount, polygons };
    }

    static getCollisionBSP(p: SETDParser): NodeCollisionBSP {
        const hierarchyBase = this.getHierarchyBase(p);
        const enabled = p.getBoolean();
        const root = this.getCollisionBSPNode(p);
        return { ...hierarchyBase, enabled, root };
    }

    static getPS2Water(p: SETDParser): NodePS2Water {
        const shape = this.getShape(p);
        const ripplesElevationCoef = p.getFloat();
        const dampingFactor = p.getFloat();
        const speedFactor = p.getS32();
        const density = p.getFloat();
        const clusterSize = p.getFloat();
        const uvScale = p.getFloat();
        const origin = p.getVec3();
        const clusterMapSizeX = p.getS32();
        const clusterMapSizeY = p.getS32();
        const distanceCoef = p.getFloat();
        const maxViewDistance = p.getFloat();
        const lodHoldTime = p.getFloat();
        const clusterCount = p.getS32();
        const clusters: NodePS2WaterCluster[] = Array(clusterCount);
        for (let i = 0; i < clusterCount; i++) {
            const index = p.getS32();
            const clusterOrigin = p.getVec3();
            const hasObstacles = p.getBoolean();
            const aquaBitMap = hasObstacles ? [p.getU32(), p.getU32()] : [];
            clusters[i] = { index, origin: clusterOrigin, hasObstacles, aquaBitMap };
        }
        const indexListCount = p.getS32();
        const shaderNodes: number[] = Array(indexListCount);
        for (let i = 0; i < indexListCount; i++) {
            shaderNodes[i] = p.getU32();
        }
        return {
            ...shape,
            ripplesElevationCoef, dampingFactor, speedFactor, density, clusterSize, uvScale, origin, clusterMapSizeX, clusterMapSizeY,
            distanceCoef, maxViewDistance, lodHoldTime, clusterCount, clusters, indexListCount, shaderNodes
        };
    }

    static getConstraint(p: SETDParser): NodeConstraint {
        const transform = this.getTransform(p);
        const type = p.getS32();
        const constrainedTransformNode = p.getU32();
        const targetCount = p.getS32();
        const targetNodes: number[] = Array(targetCount);
        for (let i = 0; i < targetCount; i++) {
            targetNodes[i] = p.getU32();
        }
        const targetWeights: number[] = Array(targetCount);
        for (let i = 0; i < targetCount; i++) {
            targetWeights[i] = p.getFloat();
        }
        const worldUpType = p.getS32();
        const worldUpObjectNode = p.getU32();
        const aimVector = p.getVec3();
        const upVector = p.getVec3();
        const worldUpVector = p.getVec3();
        const offset = p.getVec3();
        const offsetPolarity = p.getFloat();
        return {
            ...transform,
            type, constrainedTransformNode, targetCount, targetNodes, targetWeights, worldUpType, worldUpObjectNode, aimVector, upVector,
            worldUpVector, offset, offsetPolarity
        };
    }

    static getTrigger(p: SETDParser): NodeTrigger {
        const hierarchyBase = this.getHierarchyBase(p);
        const state = p.getBoolean();
        const type = p.getS32();
        const onValue = p.getFloat();
        const offValue = p.getFloat();
        const transitionInterval = p.getFloat();
        const animationManagerNode = p.getU32();
        const onClipNode = p.getU32();
        const offClipNode = p.getU32();
        const upTriggerNode = p.getU32();
        const downTriggerNode = p.getU32();
        const soundOn = p.getS32();
        const soundOff = p.getS32();
        const activationDistance = p.getFloat();
        return {
            ...hierarchyBase,
            state, type, onValue, offValue, transitionInterval, animationManagerNode, onClipNode, offClipNode, upTriggerNode, downTriggerNode,
            soundOn, soundOff, activationDistance
        };
    }

    static getPortalCell(p: SETDParser): NodePortalCell {
        const hierarchyBase = this.getHierarchyBase(p);
        const portalCount = p.getS32();
        const portalNodes: number[] = Array(portalCount);
        for (let i = 0; i < portalCount; i++) {
            portalNodes[i] = p.getU32();
        }
        return { ...hierarchyBase, portalCount, portalNodes };
    }

    static getPortal(p: SETDParser): NodePortal {
        const base = this.getBase(p);
        const open = p.getBoolean();
        const cellANode = p.getU32();
        const cellBNode = p.getU32();
        const polygonCount = p.getU32();
        const polygons: vec3[] = Array(polygonCount);
        for (let i = 0; i < polygonCount; i++) {
            polygons[i] = p.getVec3();
        }
        return { ...base, open, cellANode, cellBNode, polygonCount, polygons };
    }

    static getLightGroup(p: SETDParser): NodeLightGroup {
        const hierarchyBase = this.getHierarchyBase(p);
        const color = p.getVec4();
        const intensity = p.getFloat();
        const delay = p.getFloat();
        const enabled = p.getBoolean();
        return { ...hierarchyBase, color, intensity, delay, enabled };
    }
}

export class SETDMRB {
    public graph: Graph;
    private parser: SETDParser;

    constructor(data: ArrayBufferSlice) {
        this.parser = new SETDParser(data.createDataView());
        // can be multiple graphs back to back, but assuming only one
        this.graph = this.getGraph();
        if (this.parser.offset + 1 < data.byteLength) {
            console.warn("Did not reach end of file! There are likely multiple graphs");
        }
    }

    private getGraph(): Graph {
        const activeCamera = this.parser.getAlignedString();

        // entire file needs to read (ugh) and this is nearly all of it
        const nodeCount = this.parser.getS32();
        const nodes: SETDNode[] = Array(nodeCount);
        for (let i = 0; i < nodeCount; i++) {
            nodes[i] = this.getNode();
        }

        const linkCount = this.parser.getS32();
        const links: HierarchyLink[] = Array(linkCount);
        for (let i = 0; i < linkCount; i++) {
            links[i] = {
                parentNodeId: this.parser.getU32(),
                childNodeId: this.parser.getU32()
            };
        }

        const connectionCount = this.parser.getS32();
        const connections: Connection[] = Array(connectionCount);
        for (let i = 0; i < connectionCount; i++) {
            connections[i] = {
                inputNodeId: this.parser.getU32(),
                inputAttributeId: this.parser.getU32(),
                inputIndex: this.parser.getU32(),
                outputNodeId: this.parser.getU32(),
                outputAttributeId: this.parser.getU32(),
                outputIndex: this.parser.getU32(),
                attributeType: this.parser.getU32(),
                conversionFactor: this.parser.getFloat()
            };
        }

        const crossConnectionCount = this.parser.getS32();
        const crossConnections: CrossConnection[] = Array(crossConnectionCount);
        for (let i = 0; i < crossConnectionCount; i++) {
            crossConnections[i] = {
                inputNodeGraph: this.parser.getU32(),
                outputNodeGraph: this.parser.getU32(),
                inputNodeId: this.parser.getU32(),
                outputNodeId: this.parser.getU32(),
                inputAttributeId: this.parser.getU32(),
                outputAttributeId: this.parser.getU32(),
                inputIndex: this.parser.getU32(),
                outputIndex: this.parser.getU32(),
                conversionFactor: this.parser.getFloat()
            };
        }

        return { activeCamera, nodeCount, nodes, linkCount, links, connectionCount, connections, crossConnectionCount, crossConnections };
    }

    private getNode(): SETDNode {
        const type = this.parser.getU32();
        let data;
        switch (type as SETDNodeType) {
            case SETDNodeType.ANIMATION_CURVE:
                data = NodeParser.getAnimationCurve(this.parser);
                break;
            case SETDNodeType.TEXTURE:
                data = NodeParser.getTexture(this.parser);
                break;
            case SETDNodeType.PS2_MESH:
            case SETDNodeType.PS2_DEFORMED_MESH:
                data = NodeParser.getPS2Mesh(this.parser);
                break;
            case SETDNodeType.TRANSFORM:
                data = NodeParser.getTransform(this.parser);
                break;
            case SETDNodeType.FULL_TRANSFORM:
                data = NodeParser.getFullTransform(this.parser);
                break;
            case SETDNodeType.STATIC_TRANSFORM:
                data = NodeParser.getStaticTransform(this.parser);
                break;
            case SETDNodeType.SHADER:
            case SETDNodeType.PS2_SHADER:
                data = NodeParser.getShader(this.parser);
                break;
            case SETDNodeType.JOINT:
                data = NodeParser.getJoint(this.parser);
                break;
            case SETDNodeType.RAMP:
                data = NodeParser.getRamp(this.parser, false) as NodeRamp;
                break;
            case SETDNodeType.COLOR_RAMP:
                data = NodeParser.getRamp(this.parser, true) as NodeColorRamp;
                break;
            case SETDNodeType.CUSTOM:
                data = NodeParser.getCustom(this.parser);
                break;
            case SETDNodeType.GENERAL_ATTRIBUTES:
                data = NodeParser.getGeneralAttributes(this.parser);
                break;
            case SETDNodeType.CLIP:
                data = NodeParser.getClip(this.parser);
                break;
            case SETDNodeType.PARTICLE_SHAPE:
                data = NodeParser.getParticleShape(this.parser);
                break;
            case SETDNodeType.EMITTER:
                data = NodeParser.getEmitter(this.parser);
                break;
            case SETDNodeType.GRAPH_LOADER:
                data = NodeParser.getGraphLoader(this.parser);
                break;
            case SETDNodeType.ANIMATION_MANAGER:
                data = NodeParser.getAnimationManager(this.parser);
                break;
            case SETDNodeType.LIGHT:
                data = NodeParser.getLight(this.parser);
                break;
            case SETDNodeType.PS2_CLUSTER_MESH:
                data = NodeParser.getPS2ClusterMesh(this.parser);
                break;
            case SETDNodeType.CAMERA:
                data = NodeParser.getCamera(this.parser);
                break;
            case SETDNodeType.FIELD:
                data = NodeParser.getField(this.parser);
                break;
            case SETDNodeType.SPECULAR_ENV:
                data = NodeParser.getSpecularEnv(this.parser);
                break;
            case SETDNodeType.PS2_BLEND_MESH:
                data = NodeParser.getPS2BlendMesh(this.parser);
                break;
            case SETDNodeType.PS2_BLEND_SHAPE:
                data = NodeParser.getPS2BlendShape(this.parser);
                break;
            case SETDNodeType.COLLISION_MESH:
                data = NodeParser.getCollisionMesh(this.parser);
                break;
            case SETDNodeType.NURBS_CURVE:
                data = NodeParser.getNurbsCurve(this.parser);
                break;
            case SETDNodeType.ENVIRONMENT_FOG:
                data = NodeParser.getEnvironmentFog(this.parser);
                break;
            case SETDNodeType.COLLISION_BSP:
                data = NodeParser.getCollisionBSP(this.parser);
                break;
            case SETDNodeType.PS2_WATER:
                data = NodeParser.getPS2Water(this.parser);
                break;
            case SETDNodeType.CONSTRAINT:
                data = NodeParser.getConstraint(this.parser);
                break;
            case SETDNodeType.TRIGGER:
                data = NodeParser.getTrigger(this.parser);
                break;
            case SETDNodeType.PORTAL_CELL:
                data = NodeParser.getPortalCell(this.parser);
                break;
            case SETDNodeType.PORTAL:
                data = NodeParser.getPortal(this.parser);
                break;
            case SETDNodeType.LIGHT_GROUP:
                data = NodeParser.getLightGroup(this.parser);
                break;
            default:
                throw new Error(`Unknown node type: ${type}`);
        }
        return { type, data };
    }
}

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
