import { SceneContext, SceneDesc, SceneGroup } from "../SceneBase.js";
import { SceneGfx, ViewerRenderInput } from "../viewer.js";
import { GfxDevice } from "../gfx/platform/GfxPlatform.js";
import { GfxRenderHelper } from "../gfx/render/GfxRenderHelper.js";
import { LevelRenderer } from "./render.js"
import { GfxrAttachmentSlot } from "../gfx/render/GfxRenderGraph.js";
import { GfxRenderInstList } from "../gfx/render/GfxRenderInstManager.js";
import { makeBackbufferDescSimple, opaqueBlackFullClearRenderPassDescriptor } from "../gfx/helpers/RenderGraphHelpers.js";
import { SETDNodeType, SETDMRB, SETDNodeGraphLoader } from "./bin_mrb.js";
import { SETDMSH } from "./bin_msh.js";
import { DataFetcher } from "../DataFetcher.js";
import { c6hashFilename } from "./util.js";
import { SETDPXTBundle, SETDTexture } from "./bin_pxt.js";
import { Texture as ViewerTexture } from "../viewer.js";
import { FakeTextureHolder, TextureHolder } from "../TextureHolder.js";
import { GSPixelStorageFormat } from "../Common/PS2/GS.js";

/*
TODO

Blacklist of mrbs that don't have direct msh files to avoid 404s (or find a way to detect this before fetching)

...and all else, etc etc
*/

export interface SETDMRBInclude {
    loaderNode: number;
    tree: SETDMRBTree;
}

export interface SETDMRBTree {
    name: string;
    mrb: SETDMRB;
    msh: SETDMSH | null;
    includes: SETDMRBInclude[];
}

async function getMRBTree(dataFetcher: DataFetcher, dataPath: string, name: string, mrb: SETDMRB, cache: Map<string, SETDMRBTree>, stack: string[] = []): Promise<SETDMRBTree> {
    const mshFilename = c6hashFilename(`${name}.mrb`).toString(16).padStart(8, "0").toLowerCase();
    const mshFile = await dataFetcher.fetchData(`${dataPath}/${mshFilename}.msh`, { allow404: true });
    let msh: SETDMSH | null = null;
    if (mshFile.byteLength > 0) {
        msh = new SETDMSH(mshFile);
    }
    const tree: SETDMRBTree = { name, mrb, msh, includes: [] };
    cache.set(name, tree);
    stack = [...stack, name];
    for (const [id, n] of mrb.graph.nodes.entries()) {
        const node = n.find((x) => x.type === SETDNodeType.GRAPH_LOADER);
        if (node === undefined) {
            continue;
        }
        const subMRBFilename = (node.data as SETDNodeGraphLoader).filename.toLowerCase();
        const subName = subMRBFilename.split(".")[0];
        if (stack.includes(subName)) {
            console.warn(`MRB include cycle: ${stack.join(" > ")} > ${subName}`);
            continue;
        }
        let child = cache.get(subName);
        if (child === undefined) {
            const subMRBFile = await dataFetcher.fetchData(`${dataPath}/${subMRBFilename}`, { allow404: true });
            if (subMRBFile.byteLength === 0) {
                continue;
            }
            child = await getMRBTree(dataFetcher, dataPath, subName, new SETDMRB(subMRBFile), cache, stack);
        }
        tree.includes.push({ loaderNode: id, tree: child });
    }
    return tree;
}

class Renderer implements SceneGfx {
    public textureHolder: TextureHolder;
    private renderHelper: GfxRenderHelper;
    private renderInstListMain = new GfxRenderInstList();
    private levelRenderer: LevelRenderer;

    constructor(device: GfxDevice, tree: SETDMRBTree, pxtBundle: SETDPXTBundle) {
        const viewerTextures: ViewerTexture[] = [];
        const textures: Map<number, SETDTexture> = new Map();
        for (const [id, texture] of pxtBundle.textures.entries()) {
            const extraInfo = new Map<string, string>();
            extraInfo.set("Format", GSPixelStorageFormat[texture.format]);
            const t = new SETDTexture(device, id, texture.width, texture.height, texture.format, texture.mips.map((m) => m.pixels));
            textures.set(id, t);
            viewerTextures.push({ gfxTexture: t.gfxTexture, extraInfo });
        }
        this.textureHolder = new FakeTextureHolder(viewerTextures);
        this.renderHelper = new GfxRenderHelper(device);
        this.levelRenderer = new LevelRenderer(this.renderHelper.renderCache, tree, textures);
    }

    protected prepareToRender(device: GfxDevice, viewerInput: ViewerRenderInput): void {
        this.renderHelper.renderInstManager.setCurrentList(this.renderInstListMain);
        this.levelRenderer.prepareToRender(device, this.renderHelper, viewerInput);
        this.renderHelper.prepareToRender();
    }

    public render(device: GfxDevice, viewerInput: ViewerRenderInput): void {
        const builder = this.renderHelper.renderGraph.newGraphBuilder();
        const mainColorDesc = makeBackbufferDescSimple(GfxrAttachmentSlot.Color0, viewerInput, opaqueBlackFullClearRenderPassDescriptor);
        const mainDepthDesc = makeBackbufferDescSimple(GfxrAttachmentSlot.DepthStencil, viewerInput, opaqueBlackFullClearRenderPassDescriptor);
        const mainColorTargetID = builder.createRenderTargetID(mainColorDesc, 'Main Color');
        const mainDepthTargetID = builder.createRenderTargetID(mainDepthDesc, 'Main Depth');
        builder.pushPass((pass) => {
            pass.setDebugName('Main');
            pass.attachRenderTargetID(GfxrAttachmentSlot.Color0, mainColorTargetID);
            pass.attachRenderTargetID(GfxrAttachmentSlot.DepthStencil, mainDepthTargetID);
            pass.exec((passRenderer) => {
                this.renderInstListMain.drawOnPassRenderer(this.renderHelper.renderCache, passRenderer);
            });
        });
        this.renderHelper.antialiasingSupport.pushPasses(builder, viewerInput, mainColorTargetID);
        builder.resolveRenderTargetToExternalTexture(mainColorTargetID, viewerInput.onscreenTexture);
        this.prepareToRender(device, viewerInput);
        builder.execute();
        this.renderInstListMain.reset();
    }

    public destroy(device: GfxDevice): void {
        this.renderHelper.destroy();
        this.levelRenderer.destroy(device);
    }
}

const pathBase = "SpyroETD";
class Scene implements SceneDesc {
    constructor(public id: string, private rootMRBName: string, public name: string) {
        // root mrb name from the scene description text file under Scene > File
    }

    public async createScene(device: GfxDevice, context: SceneContext): Promise<SceneGfx> {
        device.checkForLeaks();
        const rootMRBFile = await context.dataFetcher.fetchData(`${pathBase}/${this.id}/${this.rootMRBName}.mrb`);
        const rootMRB = new SETDMRB(rootMRBFile);
        const tree = await getMRBTree(context.dataFetcher, `${pathBase}/${this.id}`, this.rootMRBName, rootMRB, new Map());
        const listFile = await context.dataFetcher.fetchData(`${pathBase}/${this.id}/pxttoccoag.zzz`);
        const bundleFile = await context.dataFetcher.fetchData(`${pathBase}/${this.id}/pxtcoag.zzz`);
        const pxtBundle = new SETDPXTBundle(listFile, bundleFile);
        return new Renderer(device, tree, pxtBundle);
    }
}

const sceneDescs = [
    "Dragon Realms",
    new Scene("THE_HUB", "the_hub", "Dragon Realms"),
    "Dragonfly Dojo",
    new Scene("L_1_DD", "ddojo", "Dragonfly Dojo"),
    new Scene("MG_DD_T", "ddtg", "Tank Minigame"),
    new Scene("MG_DD_W", "dd_speedway", "Speedway"),
    "Crop Circle Country",
    new Scene("L_2_CC", "ccc2", "Crop Circle Country"),
    new Scene("MG_CC_C", "cufo", "UFO Minigame"),
    new Scene("MG_CC_P", "ccc_platform_main", "Platforming Minigame"),
    "Luau Island",
    new Scene("L_3_LI", "lisland", "Luau Island"),
    new Scene("MG_LI_D", "drum_mg_main", "Drum Minigame"),
    new Scene("MG_LI_M", "la_manta_mg_main", "La Manta Minigame"),
    "Cloud 9",
    new Scene("L_4_C9", "c9_main", "Cloud 9"),
    new Scene("MG_C9_S", "cloud_spitfire_main", "Fire Minigame"),
    new Scene("MG_C9_W", "c9_speedway", "Speedway"),
    "Monkey Monastary",
    new Scene("L_5_MM", "mm", "Monkey Monastary"),
    new Scene("MG_MM_L", "mm_slide_mg", "Slide Minigame"),
    new Scene("MG_MM_S", "mmball", "Ball Minigame"),
    "Honey Marsh",
    new Scene("L_6_HM", "hmarsh", "Honey Marsh"),
    new Scene("MG_HM_L", "hm_slide_main", "Slide Minigame"),
    new Scene("MG_HM_T", "hm_tankmg", "Tank Minigame"),
    "Thieves Den",
    new Scene("L_7_TD", "td", "Thieves Den"),
    new Scene("MG_TD_P", "td_platform2_main", "Platforming Minigame"),
    new Scene("MG_TD_W", "td_speedway", "Speedway"),
    "Jurassic Jungle",
    new Scene("L_8_JJ", "jjungle", "Jurassic Jungle"),
    new Scene("MG_JJ_C", "jj_climbing_mg_main", "Climbing Minigame"),
    new Scene("MG_JJ_L", "jj_slide_main", "Slide Minigame"),
    "Miscellaneous Areas",
    new Scene("BOSS", "boss_arena_main", "Ripto's Arena"),
    new Scene("TITLE", "title", "Title Screen"),
    new Scene("GAMEOVER", "game_over_title", "Game Over"),
    new Scene("CREDITS1", "credits", "Credits 1"),
    new Scene("CREDITS2", "credits", "Credits 2"),
    new Scene("LANG_SEL", "credits", "Language Selection"),
    "Cutscenes",
    new Scene("C_1_INT1", "party_scene_one_a", "Party 1A"),
    new Scene("C_2_INT2", "party_scene_one_b", "Party 1B"),
    new Scene("C_3_MIDG", "midgame_sequence", "Midgame Sequence"),
    new Scene("C_4_BOS1", "boss_victory", "Boss Victory"),
    new Scene("C_5_BOS2", "party_scene_two", "Party 2"),
    "Demo Areas",
    new Scene("DEMO1", "dd_speedway", "Dragonfly Dojo (Speedway)"),
    new Scene("DEMO2", "cufo", "Crop Circle Country (UFO Minigame)"),
    new Scene("DEMO3", "ccc_platform_main", "Crop Circle Country (Platforming Minigame)"),
    new Scene("DEMO4", "mmball", "Monkey Monastary (Ball Minigame)"),
    "Loading Screens",
    new Scene("T_0_ATLS", "st_transition", "Title Screen"),
    new Scene("T_1_DD", "dd_transition", "Dragonfly Dojo"),
    new Scene("T_2_CCC", "ccc_transition", "Crop Circle Country"),
    new Scene("T_3_LI", "li_transition", "Luau Island"),
    new Scene("T_4_C9", "c9_transition", "Cloud 9"),
    new Scene("T_5_MM", "mm_transition", "Monkey Monastary"),
    new Scene("T_6_HM", "hm_transition", "Honey Marsh"),
    new Scene("T_7_TD", "td_transition", "Thieves Den"),
    new Scene("T_8_JJ", "jj_transition", "Jurassic Jungle"),
    new Scene("T_B_BOSS", "boss_transition", "Boss"),
    new Scene("T_M_MG", "mg_transition", "Minigame"),
    "Loading Screens (Static)",
    new Scene("LOGO", "logos", "Boot Screen"),
    new Scene("T_S_TITL", "demo_dd", "Title Screen"),
    new Scene("T_S_INT1", "party_one_still_a", "Party 1A"),
    new Scene("T_S_INT2", "demo_th2", "Party 1B"),
    new Scene("T_S_BOS2", "party_two_still", "Party 2"),
    new Scene("T_S_MIDG", "midgame_still", "Midgame Sequence"),
    new Scene("T_S_BOS1", "boss_win_still", "Boss Victory"),
    new Scene("T_S_CRED", "credits_still", "Credits"),
    new Scene("T_S_DEM1", "dem1_still", "Demo - Dragonfly Dojo (Speedway)"),
    new Scene("T_S_DEM2", "dem1_still", "Demo - Crop Circle Country (UFO Minigame)"),
    new Scene("T_S_DEM3", "demo_c9", "Demo - Crop Circle Country (Platforming Minigame)"),
    new Scene("T_S_DEM4", "demo_mm", "Demo - Monkey Monastary (Ball Minigame)"),
];

export const sceneGroup: SceneGroup = { id: pathBase, name: "Spyro: Enter the Dragonfly", sceneDescs };
