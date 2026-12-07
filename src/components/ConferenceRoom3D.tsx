import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { AGENTS, type AgentId, type SignalAction } from '../types/tradex.ts';
import {
  animateHumanoidRig,
  buildHumanoidAgent,
  createSharedGeometries,
  type AgentExpression,
  type HumanoidRig,
} from '../three/humanoidBuilder.ts';
import {
  createContactShadowTexture,
  createDeskBadgeTexture,
  createFloorGridTexture,
  createTableSurfaceTexture,
} from '../three/proceduralTextures.ts';

export interface ConferenceRoom3DProps {
  selectedAgentId: AgentId;
  speakingAgentId: AgentId | null;
  voiceAmplitude: number;
  agentSignals: Partial<Record<AgentId, SignalAction>>;
  cameraPreset: 'overview' | 'focus_selected' | 'master';
  onSelectAgent: (id: AgentId) => void;
  onCaptureReady?: (captureFn: () => string | null) => void;
}

const _projVec = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();

function getSeatPosition(agentId: AgentId): { pos: THREE.Vector3; lookYaw: number; isMaster: boolean } {
  if (agentId === 'master') {
    return {
      pos: new THREE.Vector3(0, 0.22, -0.35),
      lookYaw: 0,
      isMaster: true,
    };
  }
  const num = Number(agentId); // 1..9
  const angleDeg = -80 + (num - 1) * 20; // -80 to +80
  const rad = THREE.MathUtils.degToRad(angleDeg);
  const radius = 5.15;
  const x = Math.sin(rad) * radius;
  const z = 0.35 - Math.cos(rad) * radius;
  const y = num === 5 ? 0.24 : 0.0; // Elevate center #5 behind Master AI for clean sightline
  const lookYaw = Math.atan2(-x, -z);
  return {
    pos: new THREE.Vector3(x, y, z),
    lookYaw,
    isMaster: false,
  };
}

export const ConferenceRoom3D: React.FC<ConferenceRoom3DProps> = ({
  selectedAgentId,
  speakingAgentId,
  voiceAmplitude,
  agentSignals,
  cameraPreset,
  onSelectAgent,
  onCaptureReady,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const nameplateRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [contextLost, setContextLost] = useState(false);

  // Live refs so animation loop reads latest React state without rebuilding WebGL
  const stateRef = useRef({
    selectedAgentId,
    speakingAgentId,
    voiceAmplitude,
    agentSignals,
    cameraPreset,
    onSelectAgent,
  });
  stateRef.current = {
    selectedAgentId,
    speakingAgentId,
    voiceAmplitude,
    agentSignals,
    cameraPreset,
    onSelectAgent,
  };

  // Trigger camera transition whenever selectedAgentId, speakingAgentId, or cameraPreset changes
  const camTransitionRef = useRef({ active: false, goalPos: new THREE.Vector3(0, 4.7, 9.6), goalTarget: new THREE.Vector3(0, 1.35, -1.2) });

  useEffect(() => {
    const activeFocusId = speakingAgentId ?? selectedAgentId;
    if (cameraPreset === 'overview' && !speakingAgentId) {
      camTransitionRef.current = {
        active: true,
        goalPos: new THREE.Vector3(0, 4.7, 9.6),
        goalTarget: new THREE.Vector3(0, 1.35, -1.2),
      };
    } else if (cameraPreset === 'master' || activeFocusId === 'master') {
      camTransitionRef.current = {
        active: true,
        goalPos: new THREE.Vector3(0, 2.25, 3.05),
        goalTarget: new THREE.Vector3(0, 1.55, -0.35),
      };
    } else {
      const seat = getSeatPosition(activeFocusId);
      const dirToCenter = new THREE.Vector3(-seat.pos.x, 0, -seat.pos.z).normalize();
      if (dirToCenter.lengthSq() < 0.01) dirToCenter.set(0, 0, 1);
      const camPos = seat.pos
        .clone()
        .addScaledVector(dirToCenter, 2.55)
        .add(new THREE.Vector3(0, 1.85, 0));
      const camTarget = seat.pos.clone().add(new THREE.Vector3(0, 1.32, 0));
      camTransitionRef.current = {
        active: true,
        goalPos: camPos,
        goalTarget: camTarget,
      };
    }
  }, [selectedAgentId, speakingAgentId, cameraPreset]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b12);
    scene.fog = new THREE.FogExp2(0x070b12, 0.032);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 420;
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(0, 4.7, 9.6);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Studio Environment Reflection (mandatory for PBR metallic & glass depth)
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-Point Warm/Cool Studio Lighting
    const hemi = new THREE.HemisphereLight(0x7dd3fc, 0x0f172a, 0.72);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1db, 1.85);
    keyLight.position.set(5.5, 9.5, 6.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    const d = 8.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.05);
    rimLight.position.set(-6, 5, -7);
    scene.add(rimLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const overheadSoftbox = new THREE.RectAreaLight(0xfef3c7, 2.2, 6, 2.5);
      overheadSoftbox.position.set(0, 6.2, 0.5);
      overheadSoftbox.lookAt(0, 0, -1);
      scene.add(overheadSoftbox);
    }

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const disposables: Array<{ dispose: () => void }> = [];

    // Conference Room Floor
    const floorTex = createFloorGridTexture(maxAniso);
    const floorGeo = new THREE.CircleGeometry(14, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.42,
      metalness: 0.55,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    disposables.push(floorTex, floorGeo, floorMat);

    // Master AI Central Dais
    const daisGeo = new THREE.CylinderGeometry(1.15, 1.32, 0.22, 36);
    const daisMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.25,
      metalness: 0.85,
      clearcoat: 0.5,
    });
    const dais = new THREE.Mesh(daisGeo, daisMat);
    dais.position.set(0, 0.11, -0.35);
    dais.receiveShadow = true;
    scene.add(dais);
    disposables.push(daisGeo, daisMat);

    // Dais Gold Accent Ring (polygonOffset prevents z-fighting)
    const daisRingGeo = new THREE.RingGeometry(1.12, 1.18, 48);
    const daisRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const daisRing = new THREE.Mesh(daisRingGeo, daisRingMat);
    daisRing.rotation.x = -Math.PI / 2;
    daisRing.position.set(0, 0.225, -0.35);
    scene.add(daisRing);
    disposables.push(daisRingGeo, daisRingMat);

    // Tiered Platform for #5 ORION (center back behind Master)
    const backDaisGeo = new THREE.CylinderGeometry(0.9, 1.05, 0.24, 24);
    const backDais = new THREE.Mesh(backDaisGeo, daisMat);
    backDais.position.set(0, 0.12, -4.8);
    backDais.receiveShadow = true;
    scene.add(backDais);
    disposables.push(backDaisGeo);

    // Sweeping Curved Conference Table Arc
    const tableTex = createTableSurfaceTexture(maxAniso);
    const tableMat = new THREE.MeshPhysicalMaterial({
      map: tableTex,
      color: 0x162032,
      roughness: 0.22,
      metalness: 0.68,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    const tableArcGeo = new THREE.RingGeometry(3.25, 4.35, 64, 1, Math.PI * 0.04, Math.PI * 0.92);
    const tableTop = new THREE.Mesh(tableArcGeo, tableMat);
    tableTop.rotation.x = -Math.PI / 2;
    tableTop.position.set(0, 0.74, 0.35);
    tableTop.receiveShadow = true;
    scene.add(tableTop);

    // Table Outer Rim Strip
    const tableRimGeo = new THREE.TorusGeometry(4.35, 0.045, 8, 64, Math.PI * 0.92);
    const tableRimMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      metalness: 0.85,
      roughness: 0.2,
    });
    const tableRim = new THREE.Mesh(tableRimGeo, tableRimMat);
    tableRim.rotation.x = Math.PI / 2;
    tableRim.rotation.z = Math.PI * 0.04;
    tableRim.position.set(0, 0.74, 0.35);
    scene.add(tableRim);
    disposables.push(tableTex, tableMat, tableArcGeo, tableRimGeo, tableRimMat);

    // Architectural Curved Perimeter Columns & Overhead Halo
    const colGeo = new THREE.BoxGeometry(0.28, 6.2, 0.55);
    const colMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.75,
      roughness: 0.35,
    });
    for (let i = 0; i < 9; i++) {
      const a = THREE.MathUtils.degToRad(-100 + i * 25);
      const col = new THREE.Mesh(colGeo, colMat);
      col.position.set(Math.sin(a) * 9.5, 3.1, -Math.cos(a) * 9.5);
      col.rotation.y = -a;
      scene.add(col);
    }
    const ceilingRingGeo = new THREE.TorusGeometry(5.2, 0.08, 10, 64);
    const ceilingRingMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.1,
    });
    const ceilingRing = new THREE.Mesh(ceilingRingGeo, ceilingRingMat);
    ceilingRing.rotation.x = Math.PI / 2;
    ceilingRing.position.set(0, 5.4, -0.5);
    scene.add(ceilingRing);
    disposables.push(colGeo, colMat, ceilingRingGeo, ceilingRingMat);

    // Central Holographic Candlestick Matrix above Master AI's Console
    const holoGroup = new THREE.Group();
    holoGroup.position.set(0, 1.18, 1.35);
    const holoBars: THREE.Mesh[] = [];
    const barGeo = new THREE.BoxGeometry(0.09, 1, 0.09);
    const greenBarMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.8 });
    const redBarMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.8 });
    for (let i = -5; i <= 5; i++) {
      const isUp = (i + 7) % 3 !== 0;
      const bar = new THREE.Mesh(barGeo, isUp ? greenBarMat : redBarMat);
      const h = 0.22 + ((Math.abs(i) * 0.17) % 0.45);
      bar.scale.y = h;
      bar.position.set(i * 0.16, h * 0.5, Math.sin(i * 0.6) * 0.18);
      holoGroup.add(bar);
      holoBars.push(bar);
    }
    scene.add(holoGroup);
    disposables.push(barGeo, greenBarMat, redBarMat);

    // Build all 9 Humanoid Agents + Master AI
    const sharedGeos = createSharedGeometries();
    const contactShadowTex = createContactShadowTexture();
    const contactShadowGeo = new THREE.PlaneGeometry(1.15, 1.15);
    const plaqueGeo = new THREE.PlaneGeometry(0.68, 0.21);
    disposables.push(contactShadowTex, contactShadowGeo, plaqueGeo);

    const rigs = new Map<AgentId, HumanoidRig>();
    const clickables: THREE.Object3D[] = [];

    AGENTS.forEach((profile) => {
      const seat = getSeatPosition(profile.id);
      const rig = buildHumanoidAgent(profile, sharedGeos, seat.isMaster);
      rig.root.position.copy(seat.pos);
      rig.root.rotation.y = seat.lookYaw;
      scene.add(rig.root);
      rigs.set(profile.id, rig);
      clickables.push(rig.hitBox);

      // Grounded Contact Shadow
      const shadowMat = new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      });
      const shadowPlane = new THREE.Mesh(contactShadowGeo, shadowMat);
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.set(seat.pos.x, seat.pos.y + 0.015, seat.pos.z);
      scene.add(shadowPlane);
      disposables.push(shadowMat);

      // Desk Plaque facing outward/camera for numbered agents 1-9
      if (!seat.isMaster) {
        const badgeTex = createDeskBadgeTexture(
          `#${profile.number}`,
          profile.name,
          profile.accentColor,
          maxAniso,
        );
        const badgeMat = new THREE.MeshBasicMaterial({ map: badgeTex });
        const plaque = new THREE.Mesh(plaqueGeo, badgeMat);
        const forward = new THREE.Vector3(Math.sin(seat.lookYaw), 0, Math.cos(seat.lookYaw));
        plaque.position
          .copy(seat.pos)
          .addScaledVector(forward, 1.38)
          .setY(0.84);
        plaque.rotation.y = seat.lookYaw;
        plaque.rotation.x = -0.35;
        scene.add(plaque);
        disposables.push(badgeTex, badgeMat);
      }
    });

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 1.35, -1.2);
    controls.minDistance = 2.0;
    controls.maxDistance = 14.5;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;

    const handleControlStart = () => {
      camTransitionRef.current.active = false;
    };
    controls.addEventListener('start', handleControlStart);

    // Raycasting on layer 1 (hitboxes only)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 8) return; // Ignore drag orbits
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickables, false);
      if (hits.length > 0) {
        const hitAgentId = hits[0].object.userData.agentId as AgentId | undefined;
        if (hitAgentId) {
          stateRef.current.onSelectAgent(hitAgentId);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver for crisp mobile/desktop responsive canvas
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    // Export screenshot helper (renders immediately before capture)
    if (onCaptureReady) {
      onCaptureReady(() => {
        try {
          renderer.render(scene, camera);
          return renderer.domElement.toDataURL('image/png');
        } catch {
          return null;
        }
      });
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation Loop with Software-WebGL Pacing
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function updateNameplates() {
      const w = container?.clientWidth ?? 0;
      const h = container?.clientHeight ?? 0;
      if (w === 0 || h === 0) return;

      rigs.forEach((rig, id) => {
        const el = nameplateRefs.current[id];
        if (!el) return;
        rig.nameAnchor.getWorldPosition(_projVec);
        _projVec.project(camera);
        if (_projVec.z > 1 || _projVec.z < -1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          return;
        }
        const sx = ((_projVec.x + 1) / 2) * w;
        const sy = ((-_projVec.y + 1) / 2) * h;
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      });
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const {
        selectedAgentId: curSelected,
        speakingAgentId: curSpeaking,
        voiceAmplitude: curAmp,
        agentSignals: curSignals,
      } = stateRef.current;

      // Smooth damped camera preset transitions
      if (camTransitionRef.current.active) {
        const { goalPos, goalTarget } = camTransitionRef.current;
        _targetCamPos.copy(goalPos);
        _targetLookAt.copy(goalTarget);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 4.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 4.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 4.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLookAt.x, 5.2, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLookAt.y, 5.2, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLookAt.z, 5.2, dt);
        if (camera.position.distanceTo(_targetCamPos) < 0.04) {
          camTransitionRef.current.active = false;
        }
      }
      controls.update();

      // Animate central holographic candlestick bars
      holoBars.forEach((bar, i) => {
        bar.position.y = bar.scale.y * 0.5 + Math.sin(elapsed * 2.1 + i * 0.5) * 0.03;
      });

      // Animate each of the 10 humanoid agents
      const speakingPos = curSpeaking ? getSeatPosition(curSpeaking).pos : null;
      AGENTS.forEach((profile, idx) => {
        const rig = rigs.get(profile.id);
        if (!rig) return;
        const isSpeaking = curSpeaking === profile.id;
        const isSelected = curSelected === profile.id;
        const sig = curSignals[profile.id];
        const expression: AgentExpression = isSpeaking
          ? 'speaking'
          : sig === 'BUY'
            ? 'bullish'
            : sig === 'SELL'
              ? 'bearish'
              : 'neutral';

        let lookOffset = 0;
        if (speakingPos && !isSpeaking) {
          const seatPos = getSeatPosition(profile.id).pos;
          lookOffset = Math.sign(speakingPos.x - seatPos.x) * 0.6;
        }
        animateHumanoidRig(
          rig,
          dt,
          elapsed,
          isSpeaking,
          isSelected,
          isSpeaking ? curAmp : 0,
          expression,
          lookOffset,
          idx * 0.7,
        );
      });

      renderer.render(scene, camera);
      updateNameplates();

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      controls.removeEventListener('start', handleControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      Object.values(sharedGeos).forEach((g: THREE.BufferGeometry) => g.dispose());
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [onCaptureReady]);

  return (
    <div className="relative w-full h-full min-h-[340px] bg-[#070B12] select-none overflow-hidden">
      {/* Dedicated empty WebGL mount ref */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Projected Floating Seat Nameplates above every Agent (1-9 + Master AI) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {AGENTS.map((agent) => {
          const isSelected = selectedAgentId === agent.id;
          const isSpeaking = speakingAgentId === agent.id;
          const sig = agentSignals[agent.id];
          return (
            <button
              key={agent.id}
              ref={(el) => {
                nameplateRefs.current[agent.id] = el;
              }}
              type="button"
              onClick={() => onSelectAgent(agent.id)}
              className={`pointer-events-auto absolute top-0 left-0 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap shadow-md ${
                isSpeaking
                  ? 'bg-amber-500 text-slate-950 border-amber-300 font-semibold'
                  : isSelected
                    ? 'bg-slate-900/95 text-amber-300 border-amber-400/70'
                    : 'bg-[#0B121E]/85 text-slate-200 border-white/15 hover:border-amber-400/50'
              }`}
              style={{ opacity: 0 }}
            >
              <span className="font-mono text-[10px] opacity-80 mr-1">
                {agent.number === 0 ? 'MASTER' : `#${agent.number}`}
              </span>
              <span>{agent.name}</span>
              {sig && (
                <span
                  className={`ml-1.5 font-mono text-[10px] font-semibold ${
                    isSpeaking
                      ? 'text-slate-950'
                      : sig === 'BUY'
                        ? 'text-emerald-400'
                        : sig === 'SELL'
                          ? 'text-rose-400'
                          : 'text-amber-300'
                  }`}
                >
                  {sig}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* WebGL Context Lost Safe Fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#070B12] p-6 text-center">
          <p className="font-display text-lg font-semibold text-slate-100">
            3D Viewport Restoring
          </p>
          <p className="mt-1 text-sm text-slate-400">
            WebGL context paused on device GPU. Tap reload if it does not resume automatically.
          </p>
        </div>
      )}
    </div>
  );
};
