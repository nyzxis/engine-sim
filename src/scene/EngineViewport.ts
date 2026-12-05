import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getEngineGeometry } from '../engine/physics/kinematics';
import type {
  CameraPreset,
  CutawayMode,
  EngineConfig,
  TelemetryFrame,
} from '../engine/types';
import {
  buildEngineAssembly,
  type EngineAssemblyHandle,
} from './EngineAssemblyBuilder';
import {
  buildInductionAndExhaust,
  type InductionExhaustHandle,
} from './InductionExhaustBuilder';
import { EffectsSystem } from './EffectsSystem';
import {
  createMaterialPalette,
  updateThermalGlow,
  type MaterialPalette,
} from './materials';

export class EngineViewport {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;

  private engineRoot = new THREE.Group();
  private palette: MaterialPalette | null = null;
  private assembly: EngineAssemblyHandle | null = null;
  private inductionExhaust: InductionExhaustHandle | null = null;
  private effects: EffectsSystem;

  private cutawayMode: CutawayMode = 'xray';
  private resizeObserver: ResizeObserver;

  // Smooth camera transition
  private camAnimating = false;
  private camTargetPos = new THREE.Vector3();
  private camTargetLook = new THREE.Vector3();
  private seizureJoltTimer = 0;

  constructor(container: HTMLElement, initialConfig: EngineConfig) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0d11);
    this.scene.fog = new THREE.FogExp2(0x0b0d11, 0.11);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmremGenerator.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.9;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.05, 45);
    this.camera.position.set(1.55, 0.85, 1.55);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 0.45;
    this.controls.maxDistance = 8.5;
    this.controls.maxPolarAngle = Math.PI * 0.54;
    this.controls.target.set(0, 0.08, 0.1);
    this.controls.addEventListener('start', () => {
      this.camAnimating = false;
    });

    this.setupDynoCellEnvironment();

    this.scene.add(this.engineRoot);
    this.effects = new EffectsSystem();
    this.engineRoot.add(this.effects.root);

    this.rebuildEngine(initialConfig);
    this.setCameraPreset('overview');

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
  }

  private setupDynoCellEnvironment(): void {
    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    keyLight.position.set(3.2, 4.5, 2.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rimLight.position.set(-3.0, 2.4, -2.6);
    this.scene.add(rimLight);

    const underFill = new THREE.PointLight(0xf59e0b, 0.65, 6);
    underFill.position.set(0, -0.35, 0.8);
    this.scene.add(underFill);

    // Dyno cell concrete floor & precision metric grid
    const floorGeo = new THREE.PlaneGeometry(18, 18);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0e1218,
      roughness: 0.72,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.44;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(12, 24, 0x2a3547, 0x161c26);
    grid.position.y = -0.438;
    this.scene.add(grid);
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public rebuildEngine(config: EngineConfig): void {
    // Clean old engine assemblies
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
    const pal = createMaterialPalette(config.architecture.blockMaterial);
    this.palette = pal;

    const assembly = buildEngineAssembly(config, specs, pal);
    assembly.setCutawayMode(this.cutawayMode);
    this.engineRoot.add(assembly.root);
    this.assembly = assembly;

    const indEx = buildInductionAndExhaust(config, specs, assembly.anchors, pal);
    indEx.setCutawayMode(this.cutawayMode);
    this.engineRoot.add(indEx.root);
    this.inductionExhaust = indEx;

    this.effects.bindExhaustTips(indEx.exhaustTips);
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
      this.seizureJoltTimer = 0.42;
    }

    // Torque roll + engine mount shake
    const jolt =
      this.seizureJoltTimer > 0
        ? Math.sin(this.seizureJoltTimer * 85) * 0.045 * (this.seizureJoltTimer / 0.42)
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

    // Update animated internals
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

    this.effects.update(telemetry, dtSec);

    if (this.camAnimating) {
      const alpha = Math.min(1, dtSec * 6.5);
      this.camera.position.lerp(this.camTargetPos, alpha);
      this.controls.target.lerp(this.camTargetLook, alpha);
      if (this.camera.position.distanceTo(this.camTargetPos) < 0.015) {
        this.camAnimating = false;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.assembly?.dispose();
    this.inductionExhaust?.dispose();
    this.effects.dispose();
    this.palette?.dispose();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
