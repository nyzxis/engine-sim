import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { getEngineGeometry } from '../engine/physics/kinematics';
import type {
  BuildStage,
  CameraPreset,
  CutawayMode,
  EngineConfig,
  GraphicsQuality,
  TelemetryFrame,
} from '../engine/types';
import { EffectsSystem } from './EffectsSystem';
import {
  DYNO_FLOOR_Y,
  buildEngineAssembly,
  type EngineAssemblyHandle,
} from './EngineAssemblyBuilder';
import { FlowVisualizer } from './FlowVisualizer';
import { loadFormaKit, type FormaPartKit } from './FormaKit';
import {
  buildInductionAndExhaust,
  type InductionExhaustHandle,
} from './InductionExhaustBuilder';
import {
  createMaterialPalette,
  updateThermalGlow,
  type MaterialPalette,
} from './materials';
import {
  createProceduralTextures,
  type ProceduralTextureSet,
} from './textures';

export class EngineViewport {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;

  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private keyLight!: THREE.DirectionalLight;

  private textures: ProceduralTextureSet;
  private engineRoot = new THREE.Group();
  private palette: MaterialPalette | null = null;
  private assembly: EngineAssemblyHandle | null = null;
  private inductionExhaust: InductionExhaustHandle | null = null;
  private effects: EffectsSystem;
  private flowVisualizer: FlowVisualizer;

  private cutawayMode: CutawayMode = 'xray';
  private graphicsQuality: GraphicsQuality = 'high';
  private resizeObserver: ResizeObserver;

  private currentConfig: EngineConfig;
  private formaKit: FormaPartKit | null = null;
  private hasUserOrbited = false;
  private turntableActive = false;
  private buildStage: BuildStage | 'complete' = 'complete';
  private disposed = false;

  private camAnimating = false;
  private camTargetPos = new THREE.Vector3();
  private camTargetLook = new THREE.Vector3();
  private seizureJoltTimer = 0;

  constructor(container: HTMLElement, initialConfig: EngineConfig) {
    this.currentConfig = initialConfig;
    this.container = container;
    const initW = Math.max(1, container.clientWidth || 1280);
    const initH = Math.max(1, container.clientHeight || 720);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(initW, initH);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0d11);
    this.scene.fog = new THREE.FogExp2(0x0b0d11, 0.085);

    this.textures = createProceduralTextures();

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmremGenerator.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.72;

    this.camera = new THREE.PerspectiveCamera(44, initW / initH, 0.05, 45);
    this.camera.position.set(1.55, 0.85, -1.55);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 0.45;
    this.controls.maxDistance = 8.5;
    this.controls.maxPolarAngle = Math.PI * 0.54;
    this.controls.target.set(0, 0.08, 0.1);
    this.controls.addEventListener('start', () => {
      this.camAnimating = false;
      this.hasUserOrbited = true;
    });

    this.setupDynoCellEnvironment();

    this.scene.add(this.engineRoot);
    this.effects = new EffectsSystem(this.textures);
    this.engineRoot.add(this.effects.root);
    this.flowVisualizer = new FlowVisualizer(this.textures);
    this.engineRoot.add(this.flowVisualizer.root);

    // Selective HDR Bloom: high threshold (1.78) so only EGT glow and exhaust flames bloom
    this.composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(initW, initH),
      0.28,
      0.25,
      1.78
    );
    const outputPass = new OutputPass();
    this.composer.addPass(renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(outputPass);

    this.setGraphicsQuality('high');
    void loadFormaKit()
      .then((kit) => {
        if (this.disposed) return;
        this.formaKit = kit;
        this.rebuildEngine(this.currentConfig);
        if (!this.hasUserOrbited) {
          this.setCameraPreset('overview');
        }
      })
      .catch((err) => {
        console.error('[EngineViewport] Failed to load Forma CAD kit:', err);
      });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
  }

  private setupDynoCellEnvironment(): void {
    this.keyLight = new THREE.DirectionalLight(0xfff4e0, 1.95);
    this.keyLight.position.set(3.2, 4.5, 2.8);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 12;
    this.keyLight.shadow.camera.left = -2.4;
    this.keyLight.shadow.camera.right = 2.4;
    this.keyLight.shadow.camera.top = 2.4;
    this.keyLight.shadow.camera.bottom = -2.4;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.015;
    this.scene.add(this.keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rimLight.position.set(-3.0, 2.4, -2.6);
    this.scene.add(rimLight);

    const underFill = new THREE.PointLight(0xf59e0b, 0.3, 6);
    underFill.position.set(0.6, -0.05, 0.4);
    this.scene.add(underFill);

    const floorGeo = new THREE.PlaneGeometry(18, 18);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.textures.concreteFloorAlbedo,
      roughnessMap: this.textures.concreteFloorRough,
      roughness: 0.94,
      metalness: 0.04,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = DYNO_FLOOR_Y;
    floor.receiveShadow = true;
    this.scene.add(floor);
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.resolution.set(w, h);
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    const dpr = window.devicePixelRatio || 1;
    if (quality === 'high') {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
      this.keyLight.castShadow = true;
      this.bloomPass.enabled = true;
      this.effects.setQualityScale(1.0);
    } else if (quality === 'balanced') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = false;
      this.keyLight.castShadow = false;
      this.bloomPass.enabled = true;
      this.effects.setQualityScale(0.65);
    } else {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.keyLight.castShadow = false;
      this.bloomPass.enabled = false;
      this.effects.setQualityScale(0.4);
    }
    this.handleResize();
  }

  public setFlowVisible(visible: boolean): void {
    this.flowVisualizer.setVisible(visible);
  }

  public getCameraSpatialMic(): { exhaustBias: number; intakeBias: number; pan: number } {
    const z = this.camera.position.z;
    const dist = Math.max(0.5, this.camera.position.length());
    const zNorm = z / dist; // -1 = front, +1 = rear exhaust
    const exhaustBias = 0.72 + Math.max(0, zNorm) * 0.48;
    const intakeBias = 0.72 + Math.max(0, -zNorm) * 0.48;
    const pan = Math.max(-0.55, Math.min(0.55, (this.camera.position.x / dist) * 0.55));
    return { exhaustBias, intakeBias, pan };
  }

  public rebuildEngine(config: EngineConfig): void {
    this.currentConfig = config;
    if (!this.formaKit) return;

    if (this.assembly) {
      this.engineRoot.remove(this.assembly.root);
      this.assembly.dispose();
      this.assembly = null;
    }
    if (this.inductionExhaust) {
      this.engineRoot.remove(this.inductionExhaust.root);
      this.inductionExhaust.dispose();
      this.inductionExhaust = null;
    }
    if (this.palette) {
      this.palette.dispose();
      this.palette = null;
    }

    const specs = getEngineGeometry(config);
    const pal = createMaterialPalette(
      config.architecture.blockMaterial,
      config.valvetrain.valveCoverFinish ?? 'carbon_weave',
      this.textures
    );
    this.palette = pal;

    const assembly = buildEngineAssembly(config, specs, pal, this.formaKit);
    assembly.setCutawayMode(this.cutawayMode);
    assembly.setBuildStage(this.buildStage);
    this.engineRoot.add(assembly.root);
    this.assembly = assembly;

    const indEx = buildInductionAndExhaust(config, specs, assembly.anchors, pal, this.formaKit);
    indEx.setCutawayMode(this.cutawayMode);
    indEx.setBuildStage(this.buildStage);
    this.engineRoot.add(indEx.root);
    this.inductionExhaust = indEx;

    this.effects.bindAssembly(indEx.exhaustTips, assembly.anchors);
    this.flowVisualizer.bindCurves(indEx.intakeFlowCurves, indEx.exhaustFlowCurves);
  }

  public setTurntable(active: boolean): void {
    this.turntableActive = active;
    if (active) {
      this.setCameraPreset('overview');
    }
  }

  public setBuildStage(stage: BuildStage | 'complete'): void {
    this.buildStage = stage;
    this.assembly?.setBuildStage(stage);
    this.inductionExhaust?.setBuildStage(stage);

    if (stage === 'complete') return;

    const targetCutaway: CutawayMode = stage === 'internals' ? 'xray' : 'solid';
    this.setCutawayMode(targetCutaway);

    const r = this.assembly?.anchors.boundingRadius ?? 0.9;
    const scale = Math.max(0.85, r * 1.15);
    const rearZ = this.assembly?.anchors.rearZ ?? 0.35;
    const frontZ = this.assembly?.anchors.frontZ ?? -0.35;

    switch (stage) {
      case 'block':
        this.camTargetPos.set(1.22 * scale, 0.56 * scale, -1.05 * scale);
        this.camTargetLook.set(0, 0.02, 0.05);
        this.camAnimating = true;
        break;
      case 'internals':
        this.camTargetPos.set(1.06 * scale, 0.34 * scale, 0.06);
        this.camTargetLook.set(0, 0.04, 0.05);
        this.camAnimating = true;
        break;
      case 'head':
        this.camTargetPos.set(0.88 * scale, 0.85 * scale, -0.75 * scale);
        this.camTargetLook.set(0, 0.22, 0);
        this.camAnimating = true;
        break;
      case 'induction':
        this.camTargetPos.set(1.18 * scale, 0.54 * scale, frontZ - 0.86 * scale);
        this.camTargetLook.set(0, 0.14, frontZ * 0.4);
        this.camAnimating = true;
        break;
      case 'exhaust':
        // Rear-quarter hero shot framing the branded muffler & riveted nameplate clearly
        this.camTargetPos.set(0.82 * scale, 0.16 * scale, rearZ + 1.48 * scale);
        this.camTargetLook.set(0.14, -0.14, rearZ + 0.85);
        this.camAnimating = true;
        break;
      case 'ecu':
        this.camTargetPos.set(1.42 * scale, 0.68 * scale, -1.25 * scale);
        this.camTargetLook.set(0, 0.08, 0.12);
        this.camAnimating = true;
        break;
    }
  }

  public setCutawayMode(mode: CutawayMode): void {
    this.cutawayMode = mode;
    this.assembly?.setCutawayMode(mode);
    this.inductionExhaust?.setCutawayMode(mode);
  }

  public setCameraPreset(preset: CameraPreset): void {
    const r = this.assembly?.anchors.boundingRadius ?? 0.9;
    const scale = Math.max(0.85, r * 1.15);
    const rearZ = this.assembly?.anchors.rearZ ?? 0.35;
    const frontZ = this.assembly?.anchors.frontZ ?? -0.35;

    switch (preset) {
      case 'overview':
        this.camTargetPos.set(1.45 * scale, 0.72 * scale, -1.35 * scale);
        this.camTargetLook.set(0, 0.08, 0.12);
        break;
      case 'internals':
        this.camTargetPos.set(1.12 * scale, 0.32 * scale, 0.08);
        this.camTargetLook.set(0, 0.05, 0);
        break;
      case 'valvetrain':
        this.camTargetPos.set(0.65 * scale, 0.92 * scale, -0.5 * scale);
        this.camTargetLook.set(0, 0.24, 0);
        break;
      case 'induction':
        this.camTargetPos.set(1.1 * scale, 0.55 * scale, frontZ - 0.85 * scale);
        this.camTargetLook.set(0, 0.14, frontZ * 0.5);
        break;
      case 'exhaust':
        this.camTargetPos.set(1.25 * scale, 0.35 * scale, rearZ + 1.35 * scale);
        this.camTargetLook.set(0, -0.05, rearZ + 0.45);
        break;
      case 'front':
        this.camTargetPos.set(0.15, 0.25 * scale, frontZ - 1.35 * scale);
        this.camTargetLook.set(0, 0.08, 0);
        break;
    }
    this.camAnimating = true;
  }

  public renderFrame(telemetry: TelemetryFrame, dtSec: number): void {
    if (telemetry.catastrophicCrunchPulse > 0.5) {
      this.seizureJoltTimer = 0.45;
    }

    const jolt =
      this.seizureJoltTimer > 0
        ? Math.sin(this.seizureJoltTimer * 85) * 0.052 * (this.seizureJoltTimer / 0.45)
        : 0;
    this.seizureJoltTimer = Math.max(0, this.seizureJoltTimer - dtSec);

    const vib = telemetry.vibrationAmplitude;
    this.engineRoot.rotation.z =
      telemetry.torqueRollRad + (Math.random() - 0.5) * vib * 2.2 + jolt;
    this.engineRoot.position.set(
      (Math.random() - 0.5) * vib,
      (Math.random() - 0.5) * vib * 0.65,
      (Math.random() - 0.5) * vib * 0.4
    );

    this.assembly?.updateAnimation(
      telemetry.crankAngleRad,
      telemetry.crankAngleDeg,
      telemetry.cylinderFlashes,
      telemetry.cylinderStatuses,
      telemetry.knockIntensity,
      telemetry.valveFloatActive
    );

    this.inductionExhaust?.updateAnimation(
      telemetry.crankAngleRad,
      telemetry.turboRpm,
      telemetry.superchargerRpm,
      telemetry.throttle,
      dtSec
    );

    if (this.palette) {
      updateThermalGlow(this.palette.thermalMaterials, telemetry.egtC);
    }

    this.effects.update(telemetry, this.cutawayMode, dtSec);
    this.flowVisualizer.update(telemetry, dtSec);

    if (this.camAnimating) {
      const alpha = Math.min(1, dtSec * 6.5);
      this.camera.position.lerp(this.camTargetPos, alpha);
      this.controls.target.lerp(this.camTargetLook, alpha);
      if (this.camera.position.distanceTo(this.camTargetPos) < 0.015) {
        this.camAnimating = false;
      }
    } else if (this.turntableActive && !this.hasUserOrbited) {
      const ang = dtSec * 0.16;
      const dx = this.camera.position.x - this.controls.target.x;
      const dz = this.camera.position.z - this.controls.target.z;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      this.camera.position.x = this.controls.target.x + dx * cosA - dz * sinA;
      this.camera.position.z = this.controls.target.z + dx * sinA + dz * cosA;
    }

    this.controls.update();
    if (this.graphicsQuality === 'performance') {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.assembly?.dispose();
    this.inductionExhaust?.dispose();
    this.effects.dispose();
    this.flowVisualizer.dispose();
    this.palette?.dispose();
    this.textures.dispose();
    this.composer.dispose();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
