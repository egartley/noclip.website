import { SceneContext, SceneDesc, SceneGroup } from "../SceneBase.js";
import { SceneGfx, ViewerRenderInput } from "../viewer.js";
import { GfxDevice } from "../gfx/platform/GfxPlatform.js";
import { GfxRenderHelper } from "../gfx/render/GfxRenderHelper.js";
import { LevelRenderer } from "./render.js"
import { GfxrAttachmentSlot } from "../gfx/render/GfxRenderGraph.js";
import { GfxRenderInstList } from "../gfx/render/GfxRenderInstManager.js";
import { makeBackbufferDescSimple, opaqueBlackFullClearRenderPassDescriptor } from "../gfx/helpers/RenderGraphHelpers.js";
import { SETDRootMRB } from "./bin_c6.js";

class Renderer implements SceneGfx {
    private renderHelper: GfxRenderHelper;
    private renderInstListMain = new GfxRenderInstList();
    private levelRenderer: LevelRenderer;

    constructor(device: GfxDevice) {
        this.renderHelper = new GfxRenderHelper(device);
        this.levelRenderer = new LevelRenderer(this.renderHelper.renderCache);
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
    constructor(public id: string, private rootMRB: string, public name: string) {

    }

    public async createScene(device: GfxDevice, context: SceneContext): Promise<SceneGfx> {
        const mrbFile = await context.dataFetcher.fetchData(`${pathBase}/${this.id}/${this.rootMRB}.mrb`);
        const mrb = new SETDRootMRB(mrbFile).graph;
        // console.log(mrb);
        return new Renderer(device);
    }
}

const sceneDescs = [
    "The Hub",
    new Scene("THE_HUB", "the_hub", "The Hub"),
    "Dragonfly Dojo",
    new Scene("L_1_DD", "ddojo", "Dragonfly Dojo"),
    "Crop Circle Country",
    new Scene("L_2_CC", "ccc2", "Crop Circle Country"),
    "Transition Areas",
    new Scene("T_0_ATLS", "st_transition", "ATLS (Transition)"),
    new Scene("T_1_DD", "dd_transition", "Dragonfly Dojo (Transition)"),
    new Scene("T_2_CCC", "ccc_transition", "Crop Circle Country (Transition)"),
    new Scene("T_3_LI", "li_transition", "Luau Island (Transition)"),
    new Scene("T_4_C9", "c9_transition", "Cloud 9 (Transition)"),
    new Scene("T_5_MM", "mm_transition", "Monkey Monastary (Transition)"),
    new Scene("T_6_HM", "hm_transition", "Honey Marsh (Transition)"),
    new Scene("T_7_TD", "td_transition", "Thieves Den (Transition)"),
    new Scene("T_8_JJ", "jj_transition", "Jurassic Jungle (Transition)"),
    new Scene("T_B_BOSS", "boss_transition", "Boss (Transition)"),
    new Scene("T_M_MG", "mg_transition", "Minigame (Transition)"),
];

export const sceneGroup: SceneGroup = { id: pathBase, name: "Spyro: Enter the Dragonfly", sceneDescs };
