import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Eye, EyeOff, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

type ViewerMode = 'rhizome' | 'cross' | 'powder';

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function createTurmericSkinTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#B9781D');
  grad.addColorStop(0.5, '#D49222');
  grad.addColorStop(1, '#A96816');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Organic ring bands and earthy flecks
  for (let y = 12; y < 512; y += 26) {
    ctx.strokeStyle = 'rgba(92, 51, 10, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.04 + y) * 3);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(244, 196, 48, 0.14)' : 'rgba(78, 44, 12, 0.16)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createCoreTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  rad.addColorStop(0, '#FF7A00');
  rad.addColorStop(0.68, '#E65C00');
  rad.addColorStop(0.88, '#D98218');
  rad.addColorStop(1, '#9E5B10');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255, 200, 90, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(128, 128, 76, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
  grad.addColorStop(0, 'rgba(62, 39, 35, 0.36)');
  grad.addColorStop(0.6, 'rgba(62, 39, 35, 0.12)');
  grad.addColorStop(1, 'rgba(62, 39, 35, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

function buildRhizomePart(length: number, radius: number, skinMat: THREE.Material): THREE.Mesh {
  const pts: THREE.Vector2[] = [];
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = (t - 0.5) * length;
    const taper = Math.sin(t * Math.PI) * 0.85 + 0.15;
    const nodeRipple = 1 + Math.sin(t * Math.PI * 10) * 0.08;
    pts.push(new THREE.Vector2(Math.max(0.02, radius * taper * nodeRipple), y));
  }
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, skinMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export const Turmeric3DViewer: React.FC = () => {
  const { lang } = useApp();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<ViewerMode>('rhizome');
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const modeRef = useRef<ViewerMode>('rhizome');
  const cameraGoalRef = useRef<{ pos: [number, number, number]; look: [number, number, number]; active: boolean }>({
    pos: [0.4, 1.85, 4.1],
    look: [0, 0.4, 0],
    active: false,
  });
  const requestRenderRef = useRef<() => void>(() => {});

  const handleModeChange = (nextMode: ViewerMode) => {
    setMode(nextMode);
    modeRef.current = nextMode;
    if (nextMode === 'rhizome') {
      cameraGoalRef.current = { pos: [0.4, 1.85, 4.1], look: [0, 0.4, 0], active: true };
    } else if (nextMode === 'cross') {
      cameraGoalRef.current = { pos: [1.8, 1.35, 2.7], look: [-0.2, 0.45, 0], active: true };
    } else {
      cameraGoalRef.current = { pos: [-1.4, 1.85, 3.2], look: [0.85, 0.35, 0.2], active: true };
    }
    requestRenderRef.current();
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#FAF6EE');
    scene.fog = new THREE.Fog('#FAF6EE', 8, 18);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(0.4, 1.85, 4.1);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Lighting rig: warm key + cool hemisphere fill
    const hemi = new THREE.HemisphereLight('#E6F0FF', '#8D6E63', 0.65);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF1D0', 1.9);
    keyLight.position.set(3.5, 5.5, 4.0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 15;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#F4C430', 0.8);
    rimLight.position.set(-4, 2.5, -3);
    scene.add(rimLight);

    // Ground plane + contact shadow
    const tableGeo = new THREE.CylinderGeometry(4.5, 4.5, 0.1, 48);
    const tableMat = new THREE.MeshStandardMaterial({ color: '#F2EBD9', roughness: 0.85, metalness: 0.02 });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.position.y = -0.05;
    table.receiveShadow = true;
    scene.add(table);

    const shadowTex = createContactShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 3.2),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.01;
    scene.add(shadowPlane);

    // Procedural Textures & Materials
    const skinTex = createTurmericSkinTexture();
    skinTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const coreTex = createCoreTexture();
    const skinMat = new THREE.MeshStandardMaterial({
      map: skinTex,
      roughness: 0.62,
      metalness: 0.05,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      map: coreTex,
      roughness: 0.42,
      metalness: 0.02,
    });
    const bowlMat = new THREE.MeshStandardMaterial({
      color: '#7A4228',
      roughness: 0.55,
      metalness: 0.08,
    });
    const powderMat = new THREE.MeshStandardMaterial({
      color: '#F0A500',
      roughness: 0.94,
      metalness: 0.0,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      color: '#2E7D32',
      roughness: 0.42,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#B88753',
      roughness: 0.72,
      metalness: 0.02,
    });

    // Composite Hero Group (10+ parts)
    const rootGroup = new THREE.Group();

    // 1. Primary Mother Rhizome + Cut Cross Section
    const mainFinger = buildRhizomePart(1.85, 0.25, skinMat);
    mainFinger.rotation.set(0.2, 0.3, Math.PI / 2.2);
    mainFinger.position.set(-0.65, 0.34, 0.15);
    rootGroup.add(mainFinger);

    // Cross-section sliced rhizome piece
    const sliceGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.22, 28);
    const sliceMesh = new THREE.Mesh(sliceGeo, [skinMat, coreMat, coreMat]);
    sliceMesh.rotation.set(0.35, 0.4, Math.PI / 3);
    sliceMesh.position.set(-0.18, 0.24, 0.55);
    sliceMesh.castShadow = true;
    rootGroup.add(sliceMesh);

    const sliceMesh2 = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.14, 24), [skinMat, coreMat, coreMat]);
    sliceMesh2.rotation.set(0.15, -0.2, 0.25);
    sliceMesh2.position.set(-0.62, 0.08, 0.68);
    sliceMesh2.castShadow = true;
    rootGroup.add(sliceMesh2);

    // 2. Secondary fingers & buds
    const finger2 = buildRhizomePart(1.45, 0.2, skinMat);
    finger2.rotation.set(-0.2, 0.65, Math.PI / 2.05);
    finger2.position.set(-0.85, 0.22, -0.32);
    rootGroup.add(finger2);

    const bud1 = buildRhizomePart(0.55, 0.14, skinMat);
    bud1.rotation.set(0.4, 0.1, 0.65);
    bud1.position.set(-0.95, 0.42, 0.24);
    rootGroup.add(bud1);

    // 3. Clay Bowl (Lathe) + Powder Mound + Scoop
    const bowlPts = [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(0.45, 0.02),
      new THREE.Vector2(0.66, 0.2),
      new THREE.Vector2(0.76, 0.46),
      new THREE.Vector2(0.71, 0.46),
      new THREE.Vector2(0.61, 0.22),
      new THREE.Vector2(0.42, 0.08),
      new THREE.Vector2(0.0, 0.08),
    ];
    const bowlGeo = new THREE.LatheGeometry(bowlPts, 36);
    const bowl = new THREE.Mesh(bowlGeo, bowlMat);
    bowl.position.set(0.95, 0.0, 0.1);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    rootGroup.add(bowl);

    const moundGeo = new THREE.ConeGeometry(0.66, 0.52, 32, 8);
    const moundPos = moundGeo.attributes.position;
    for (let i = 0; i < moundPos.count; i++) {
      const x = moundPos.getX(i);
      const y = moundPos.getY(i);
      const z = moundPos.getZ(i);
      const jitter = Math.sin(x * 16 + z * 14) * 0.015;
      moundPos.setXYZ(i, x + jitter, y, z + jitter);
    }
    moundGeo.computeVertexNormals();
    const powderMound = new THREE.Mesh(moundGeo, powderMat);
    powderMound.position.set(0.95, 0.5, 0.1);
    powderMound.castShadow = true;
    rootGroup.add(powderMound);

    const scoopHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.65, 16), woodMat);
    scoopHandle.rotation.set(0.2, 0.3, -Math.PI / 3.2);
    scoopHandle.position.set(1.38, 0.56, 0.25);
    scoopHandle.castShadow = true;
    rootGroup.add(scoopHandle);

    // 4. Fresh Turmeric Leaves (Extrude)
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.quadraticCurveTo(0.26, 0.65, 0, 1.45);
    leafShape.quadraticCurveTo(-0.26, 0.65, 0, 0);
    const leafGeo = new THREE.ExtrudeGeometry(leafShape, { depth: 0.012, bevelEnabled: false });
    const leaf1 = new THREE.Mesh(leafGeo, leafMat);
    leaf1.rotation.set(-Math.PI / 2.25, 0.1, -0.55);
    leaf1.position.set(-0.35, 0.04, -0.55);
    leaf1.castShadow = true;
    rootGroup.add(leaf1);

    const leaf2 = new THREE.Mesh(leafGeo, leafMat);
    leaf2.scale.set(0.82, 0.82, 1);
    leaf2.rotation.set(-Math.PI / 2.15, -0.1, -0.95);
    leaf2.position.set(-0.15, 0.03, -0.45);
    rootGroup.add(leaf2);

    scene.add(rootGroup);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.0;
    controls.maxDistance = 6.5;
    controls.maxPolarAngle = Math.PI / 2.1;
    controls.target.set(0, 0.4, 0);

    controls.addEventListener('start', () => {
      cameraGoalRef.current.active = false;
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const requestRender = () => {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const delta = Math.min(clock.getDelta(), 0.05);
        let stillAnimating = false;

        if (cameraGoalRef.current.active) {
          _targetPos.set(...cameraGoalRef.current.pos);
          _targetLook.set(...cameraGoalRef.current.look);
          const factor = isSoftwareGl ? 1 : 1 - Math.exp(-5.5 * delta);
          camera.position.lerp(_targetPos, factor);
          controls.target.lerp(_targetLook, factor);
          if (camera.position.distanceTo(_targetPos) < 0.02) {
            camera.position.copy(_targetPos);
            controls.target.copy(_targetLook);
            cameraGoalRef.current.active = false;
          } else {
            stillAnimating = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || stillAnimating) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    // Initial render
    requestRender();

    return () => {
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      skinTex.dispose();
      coreTex.dispose();
      shadowTex.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const labels = {
    rhizome: lang === 'mr' ? 'संपूर्ण हळद कंद' : lang === 'hi' ? 'साबुत हल्दी कंद' : 'Whole Rhizome',
    cross: lang === 'mr' ? 'आतील केशरी गाभा' : lang === 'hi' ? 'अंदरूनी करक्यूमिन कोर' : 'Curcumin Cross-Section',
    powder: lang === 'mr' ? 'हळद पावडर व भांडे' : lang === 'hi' ? 'हल्दी पाउडर बाउल' : 'Cold-Milled Powder',
  };

  return (
    <div className="relative h-[380px] sm:h-[440px] w-full overflow-hidden rounded-2xl border border-[#E6DEC8] bg-[#FAF6EE]">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      <div className="pointer-events-none absolute top-4 left-4 rounded-lg bg-[#FFFFFF]/90 px-3 py-1.5 text-xs font-medium text-[#3E2723] border border-[#E6DEC8]">
        {lang === 'mr'
          ? '३D निरीक्षण · फिरवण्यासाठी ड्रॅग करा'
          : lang === 'hi'
          ? '3D दृश्य · घुमाने के लिए ड्रैग करें'
          : 'Interactive 3D · Drag to inspect'}
      </div>

      {/* Collapsible Bottom Control Dock (no backdrop-blur over WebGL) */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[94%]">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E6DEC8] bg-[#FFFFFF] px-3 py-1 text-[11px] font-medium text-[#5D4037] shadow-sm hover:text-[#3E2723] cursor-pointer"
        >
          {dockCollapsed ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
          <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
        </button>

        {!dockCollapsed && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-[#E6DEC8] bg-[#FFFFFF] p-1.5 shadow-sm">
            {(['rhizome', 'cross', 'powder'] as ViewerMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleModeChange(m)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === m ? 'bg-[#3E2723] text-white' : 'text-[#5D4037] hover:bg-[#FDFBF7]'
                }`}
              >
                {labels[m]}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleModeChange('rhizome')}
              title="Reset Camera"
              className="inline-flex items-center justify-center rounded-lg p-1.5 text-[#5D4037] hover:bg-[#FDFBF7] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
