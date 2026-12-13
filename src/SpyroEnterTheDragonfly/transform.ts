import { mat4, quat, vec3 } from "gl-matrix";
import { SETDMRB, SETDNode, SETDNodePS2ClusterMesh, SETDNodeFullTransform, SETDNodeJoint, SETDNodeStaticTransform, SETDNodeTransform, SETDNodeType } from "./bin_mrb";

const ROTATE_ORDERS = ["xyz", "yzx", "zxy", "xzy", "yxz", "zyx"];
const AXIS_ROTATIONS = { x: mat4.rotateX, y: mat4.rotateY, z: mat4.rotateZ };

const SCRATCH_MAT = mat4.create();
const SCRATCH_VEC3 = vec3.create();

function translate(m: mat4, v: ArrayLike<number>, sign = 1): void {
    mat4.translate(m, m, vec3.set(SCRATCH_VEC3, v[0] * sign, v[1] * sign, v[2] * sign));
}

function scale(m: mat4, v: ArrayLike<number>): void {
    mat4.scale(m, m, vec3.set(SCRATCH_VEC3, v[0], v[1], v[2]));
}

function rotateEuler(m: mat4, r: ArrayLike<number>, order = 0): void {
    const axes = ROTATE_ORDERS[order] ?? ROTATE_ORDERS[0];
    for (let i = 2; i >= 0; i--) {
        const axis = axes[i] as "x" | "y" | "z";
        AXIS_ROTATIONS[axis](m, m, r["xyz".indexOf(axis)]);
    }
}

function rotateQuat(m: mat4, q: ArrayLike<number>): void {
    mat4.mul(m, m, mat4.fromQuat(SCRATCH_MAT, quat.fromValues(q[0], q[1], q[2], q[3])));
}

function rotate(m: mat4, t: SETDNodeTransform): void {
    if (t.rotateType === 0) {
        rotateEuler(m, t.rotate, t.rotateOrder);
    } else {
        rotateQuat(m, t.quat);
    }
}

function shear(m: mat4, s: ArrayLike<number>): void {
    mat4.identity(SCRATCH_MAT);
    SCRATCH_MAT[4] = s[0];
    SCRATCH_MAT[8] = s[1];
    SCRATCH_MAT[9] = s[2];
    mat4.mul(m, m, SCRATCH_MAT);
}

function hasTransform(data: any): data is SETDNodeTransform {
    return data.translate !== undefined && data.rotateOrder !== undefined;
}

export function getLocalMatrix(node: SETDNode): mat4 {
    const m = mat4.create();
    if (node.type === SETDNodeType.STATIC_TRANSFORM) {
        return mat4.copy(m, (node.data as SETDNodeStaticTransform).matrix);
    }
    if (!hasTransform(node.data)) {
        return m;
    }
    const t = node.data;
    translate(m, t.translate);
    if (node.type === SETDNodeType.JOINT) {
        const j = t as SETDNodeJoint;
        rotateQuat(m, j.jointOrient);
        rotate(m, j);
        rotateQuat(m, j.rotateOrient);
        scale(m, j.scale);
    } else if (node.type === SETDNodeType.FULL_TRANSFORM) {
        const f = t as SETDNodeFullTransform;
        translate(m, f.rotatePivotTranslate);
        translate(m, f.rotatePivot);
        rotate(m, f);
        rotateEuler(m, f.rotateAxis);
        translate(m, f.rotatePivot, -1);
        translate(m, f.scalePivotTranslate);
        translate(m, f.scalePivot);
        shear(m, f.shear);
        scale(m, f.scale);
        translate(m, f.scalePivot, -1);
    } else {
        rotate(m, t);
        scale(m, t.scale);
    }
    return m;
}

export function computeWorldMatrices(mrb: SETDMRB): Map<number, mat4> {
    const nodes = mrb.graph.nodes;
    const parents = new Map<number, number>();
    for (const link of mrb.graph.links) {
        parents.set(link.childNodeId, link.parentNodeId);
    }

    const world = new Map<number, mat4>();
    const visiting = new Set<number>();
    const getWorld = (id: number): mat4 => {
        let m = world.get(id);
        if (m !== undefined) {
            return m;
        }
        const list = nodes.get(id)!;
        const node = list.find((n) => (n.data as any).visible !== undefined) ?? list[0];
        m = getLocalMatrix(node);
        const parentId = parents.get(id);
        const inherits = !hasTransform(node.data) || node.data.inheritsTransform;
        visiting.add(id);
        if (parentId !== undefined && nodes.has(parentId) && !visiting.has(parentId) && inherits) {
            mat4.mul(m, getWorld(parentId), m);
        }
        visiting.delete(id);
        world.set(id, m);
        return m;
    };

    for (const id of nodes.keys()) {
        getWorld(id);
    }
    return world;
}

export function computeSkinnedMeshMatrices(mrb: SETDMRB, worldMatrices: Map<number, mat4>): Map<number, mat4> {
    const result = new Map<number, mat4>();
    for (const nodes of mrb.graph.nodes.values()) {
        for (const node of nodes) {
            if (node.type !== SETDNodeType.PS2_CLUSTER_MESH) {
                continue;
            }
            const cluster = node.data as SETDNodePS2ClusterMesh;
            const jointWorld = worldMatrices.get(cluster.transformNodes[0]);
            if (jointWorld === undefined || result.has(cluster.originalMeshNode)) {
                continue;
            }
            const m = mat4.mul(mat4.create(), jointWorld, cluster.bindMatrices[0]);
            result.set(cluster.originalMeshNode, mat4.mul(m, m, cluster.matrix));
        }
    }
    return result;
}
