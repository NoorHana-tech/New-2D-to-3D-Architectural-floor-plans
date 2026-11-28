import React, { useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  CameraPreset,
  FloorPlanProject,
  LightingPreset,
  Opening,
  Wall,
} from '../types/floorplan';
import { getFloorTexture } from '../three/proceduralTextures';
import { buildFurnitureMesh } from '../three/furnitureBuilder';

export interface Viewport3DHandle {
  exportGLB: () => void;
  resetCamera: (preset?: CameraPreset) => void;
}

interface Viewport3DProps {
  project: FloorPlanProject;
  cameraPreset: CameraPreset;
  lightingPreset: LightingPreset;
  cutawayWalls: boolean;
  showFurniture: boolean;
  showRoof: boolean;
  selectedId: string | null;
  onSelect: (id: string | null, kind?: 'room' | 'furniture') => void;
}

export const Viewport3D = React.forwardRef<Viewport3DHandle, Viewport3DProps>(
  (
    {
      project,
      cameraPreset,
      lightingPreset,
      cutawayWalls,
      showFurniture,
      showRoof,
      selectedId,
      onSelect,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const modelGroupRef = useRef<THREE.Group | null>(null);
    const lightsGroupRef = useRef<THREE.Group | null>(null);
    const centerRef = useRef<THREE.Vector3>(new THREE.Vector3(4, 0, 4));
    const spanRef = useRef<number>(10);
    const presetRef = useRef<CameraPreset>(cameraPreset);
    const keysPressed = useRef<Set<string>>(new Set());

    presetRef.current = cameraPreset;

    const applyCameraPreset = (preset: CameraPreset) => {
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (!cam || !ctrl) return;
      const c = centerRef.current;
      const span = Math.max(6, spanRef.current);

      if (preset === 'top') {
        cam.position.set(c.x, span * 1.45, c.z + 0.01);
        ctrl.target.set(c.x, 0, c.z);
      } else if (preset === 'isometric') {
        cam.position.set(c.x + span * 0.95, span * 0.95, c.z + span * 0.95);
        ctrl.target.set(c.x, 0.8, c.z);
      } else if (preset === 'walkthrough') {
        const living = project.rooms.find((r) => r.type === 'living') || project.rooms[0];
        const rx = living ? living.x + living.width * 0.35 : c.x;
        const rz = living ? living.z + living.depth * 0.65 : c.z;
        cam.position.set(rx, 1.65, rz);
        ctrl.target.set(rx + 1.4, 1.5, rz - 1.4);
      } else {
        cam.position.set(c.x + span * 0.72, span * 0.68, c.z + span * 0.85);
        ctrl.target.set(c.x, 0.7, c.z);
      }
      ctrl.update();
    };

    useImperativeHandle(ref, () => ({
      resetCamera: (preset?: CameraPreset) => applyCameraPreset(preset || presetRef.current),
      exportGLB: () => {
        if (!modelGroupRef.current) return;
        const exporter = new GLTFExporter();
        exporter.parse(
          modelGroupRef.current,
          (result) => {
            const blob =
              result instanceof ArrayBuffer
                ? new Blob([result], { type: 'model/gltf-binary' })
                : new Blob([JSON.stringify(result)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${project.name.toLowerCase().replace(/\s+/g, '_')}.glb`;
            a.click();
            URL.revokeObjectURL(url);
          },
          (err) => {
            console.error('GLTF export failed', err);
          },
          { binary: true }
        );
      },
    }));

    // Initialize WebGL Scene once
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#0b1220');
      sceneRef.current = scene;

      const width = container.clientWidth || 800;
      const height = container.clientHeight || 600;
      const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 200);
      camera.position.set(10, 9, 12);
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.45;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.maxPolarAngle = Math.PI / 2 - 0.03;
      controls.minDistance = 0.8;
      controls.maxDistance = 65;
      controlsRef.current = controls;

      // Ground plane & subtle architectural grid
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(120, 120),
        new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.95 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -0.05;
      ground.receiveShadow = true;
      scene.add(ground);

      const grid = new THREE.GridHelper(60, 60, 0x334155, 0x1e293b);
      grid.position.y = -0.04;
      scene.add(grid);

      const lightsGroup = new THREE.Group();
      scene.add(lightsGroup);
      lightsGroupRef.current = lightsGroup;

      const modelGroup = new THREE.Group();
      scene.add(modelGroup);
      modelGroupRef.current = modelGroup;

      // Raycaster for click selection
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let downPos = { x: 0, y: 0 };

      const onPointerDown = (e: PointerEvent) => {
        downPos = { x: e.clientX, y: e.clientY };
      };
      const onPointerUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(modelGroup.children, true);
        for (const hit of hits) {
          let curr: THREE.Object3D | null = hit.object;
          while (curr) {
            if (curr.userData?.entityId) {
              onSelect(curr.userData.entityId, curr.userData.entityKind);
              return;
            }
            curr = curr.parent;
          }
        }
        onSelect(null);
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const onKeyDown = (e: KeyboardEvent) => {
        if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
        keysPressed.current.add(e.key.toLowerCase());
      };
      const onKeyUp = (e: KeyboardEvent) => {
        keysPressed.current.delete(e.key.toLowerCase());
      };
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);

      const resizeObserver = new ResizeObserver(() => {
        if (!container) return;
        const nw = container.clientWidth;
        const nh = container.clientHeight;
        if (nw > 0 && nh > 0) {
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh);
        }
      });
      resizeObserver.observe(container);

      let raf = 0;
      const forward = new THREE.Vector3();
      const right = new THREE.Vector3();

      const animate = () => {
        raf = requestAnimationFrame(animate);

        // WASD walkthrough movement
        if (keysPressed.current.size > 0) {
          const speed = presetRef.current === 'walkthrough' ? 0.07 : 0.14;
          camera.getWorldDirection(forward);
          forward.y = 0;
          forward.normalize();
          right.crossVectors(forward, camera.up).normalize();

          const move = new THREE.Vector3();
          if (keysPressed.current.has('w') || keysPressed.current.has('arrowup')) move.add(forward);
          if (keysPressed.current.has('s') || keysPressed.current.has('arrowdown')) move.sub(forward);
          if (keysPressed.current.has('d') || keysPressed.current.has('arrowright')) move.add(right);
          if (keysPressed.current.has('a') || keysPressed.current.has('arrowleft')) move.sub(right);

          if (move.lengthSq() > 0) {
            move.normalize().multiplyScalar(speed);
            camera.position.add(move);
            controls.target.add(move);
          }
        }

        controls.update();
        renderer.render(scene, camera);
      };
      animate();

      const onContextLost = (e: Event) => {
        e.preventDefault();
      };
      const onContextRestored = () => {
        renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      return () => {
        cancelAnimationFrame(raf);
        resizeObserver.disconnect();
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        controls.dispose();
        pmrem.dispose();
        renderer.dispose();
      };
    }, []);

    // Update lighting preset
    useEffect(() => {
      const scene = sceneRef.current;
      const lights = lightsGroupRef.current;
      if (!scene || !lights) return;
      lights.clear();

      const c = centerRef.current;
      let bgHex = '#0f172a';
      let sunColor = 0xfff8eb;
      let sunIntensity = 2.0;
      let sunPos: [number, number, number] = [c.x + 14, 20, c.z + 10];
      let hemiSky = 0xdbeafe;
      let hemiGround = 0x334155;
      let hemiInt = 0.85;

      if (lightingPreset === 'golden') {
        bgHex = '#1c1917';
        sunColor = 0xffb36b;
        sunIntensity = 2.4;
        sunPos = [c.x - 16, 8, c.z + 14];
        hemiSky = 0xfde68a;
        hemiGround = 0x44403c;
        hemiInt = 0.7;
      } else if (lightingPreset === 'night') {
        bgHex = '#050814';
        sunColor = 0x93c5fd;
        sunIntensity = 0.55;
        sunPos = [c.x + 10, 18, c.z - 12];
        hemiSky = 0x1e3a8a;
        hemiGround = 0x0f172a;
        hemiInt = 0.35;
      }

      scene.background = new THREE.Color(bgHex);
      const hemi = new THREE.HemisphereLight(hemiSky, hemiGround, hemiInt);
      lights.add(hemi);

      const sun = new THREE.DirectionalLight(sunColor, sunIntensity);
      sun.position.set(...sunPos);
      sun.target.position.set(c.x, 0, c.z);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.near = 1;
      sun.shadow.camera.far = 65;
      const d = Math.max(14, spanRef.current * 1.1);
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
      lights.add(sun, sun.target);

      // Warm interior room lights (stronger at night)
      for (const r of project.rooms) {
        const pt = new THREE.PointLight(
          0xffe4b5,
          lightingPreset === 'night' ? 3.2 : 0.65,
          Math.max(r.width, r.depth) * 1.9,
          1.6
        );
        pt.position.set(r.x + r.width / 2, project.wallHeight - 0.35, r.z + r.depth / 2);
        lights.add(pt);
      }
    }, [lightingPreset, project.rooms, project.wallHeight]);

    // Respond to cameraPreset changes
    useEffect(() => {
      applyCameraPreset(cameraPreset);
    }, [cameraPreset]);

    // Rebuild 3D architectural geometry whenever project changes
    useEffect(() => {
      const group = modelGroupRef.current;
      if (!group) return;

      // Clean old geometries/materials cleanly to avoid GPU memory growth
      while (group.children.length > 0) {
        const ch = group.children[0];
        ch.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
          if (mesh.material) {
            if (Array.isArray(mesh.material)) {
              mesh.material.forEach((m) => m.dispose());
            } else {
              mesh.material.dispose();
            }
          }
        });
        group.remove(ch);
      }

      // Compute center and span
      let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
      for (const r of project.rooms) {
        minX = Math.min(minX, r.x);
        minZ = Math.min(minZ, r.z);
        maxX = Math.max(maxX, r.x + r.width);
        maxZ = Math.max(maxZ, r.z + r.depth);
      }
      if (!Number.isFinite(minX)) {
        minX = 0; minZ = 0; maxX = 8; maxZ = 6;
      }
      centerRef.current.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
      spanRef.current = Math.max(maxX - minX, maxZ - minZ, 6);

      // Foundation plinth slab
      const slabW = maxX - minX + 0.8;
      const slabD = maxZ - minZ + 0.8;
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(slabW, 0.14, slabD),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 })
      );
      slab.position.set((minX + maxX) / 2, -0.07, (minZ + maxZ) / 2);
      slab.receiveShadow = true;
      group.add(slab);

      // 1. Rooms: Floors + Optional Translucent Roof
      for (const r of project.rooms) {
        const tex = getFloorTexture(r.floorMaterial, r.width, r.depth);
        const isSelected = selectedId === r.id;
        const floorMat = new THREE.MeshStandardMaterial({
          map: tex,
          roughness: r.floorMaterial === 'marble' ? 0.25 : 0.72,
          metalness: 0.04,
          emissive: isSelected ? new THREE.Color('#0284c7') : new THREE.Color('#000000'),
          emissiveIntensity: isSelected ? 0.18 : 0,
        });
        const floorMesh = new THREE.Mesh(
          new THREE.BoxGeometry(r.width, 0.04, r.depth),
          floorMat
        );
        floorMesh.position.set(r.x + r.width / 2, 0.02, r.z + r.depth / 2);
        floorMesh.receiveShadow = true;
        floorMesh.userData = { entityId: r.id, entityKind: 'room' };
        group.add(floorMesh);

        if (isSelected) {
          const outline = new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(r.width + 0.04, 0.06, r.depth + 0.04)),
            new THREE.LineBasicMaterial({ color: '#38bdf8' })
          );
          outline.position.set(r.x + r.width / 2, 0.04, r.z + r.depth / 2);
          group.add(outline);
        }

        if (showRoof && r.type !== 'balcony') {
          const roof = new THREE.Mesh(
            new THREE.BoxGeometry(r.width + 0.18, 0.1, r.depth + 0.18),
            new THREE.MeshStandardMaterial({
              color: '#e2e8f0',
              roughness: 0.65,
              transparent: true,
              opacity: 0.85,
            })
          );
          roof.position.set(r.x + r.width / 2, project.wallHeight + 0.05, r.z + r.depth / 2);
          roof.castShadow = true;
          group.add(roof);
        }
      }

      // 2. Walls with real architectural door & window cutouts
      const effectiveWallHeight = cutawayWalls
        ? Math.min(1.25, project.wallHeight * 0.45)
        : project.wallHeight;

      const buildWallWithCutouts = (wall: Wall, wallOpenings: Opening[]) => {
        const dx = wall.x2 - wall.x1;
        const dz = wall.z2 - wall.z1;
        const len = Math.hypot(dx, dz);
        if (len < 0.08) return;
        const angle = Math.atan2(dz, dx);

        if (wall.isRailing) {
          const railGroup = new THREE.Group();
          railGroup.position.set(wall.x1, 0, wall.z1);
          railGroup.rotation.y = -angle;
          const railMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.55 });
          const postMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.5 });
          const railH = Math.min(0.95, effectiveWallHeight);

          const topRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.08), railMat);
          topRail.position.set(len / 2, railH, 0);
          topRail.castShadow = true;
          const botRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.07), railMat);
          botRail.position.set(len / 2, 0.12, 0);
          railGroup.add(topRail, botRail);

          const postCount = Math.max(2, Math.round(len / 2.4) + 1);
          for (let i = 0; i < postCount; i++) {
            const px = (i / (postCount - 1)) * len;
            const postH = i === 0 || i === postCount - 1 ? Math.min(effectiveWallHeight, 2.5) : railH + 0.04;
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, postH, 0.11), postMat);
            post.position.set(px, postH / 2, 0);
            post.castShadow = true;
            railGroup.add(post);
          }

          const balCount = Math.max(2, Math.floor(len / 0.22));
          for (let i = 1; i < balCount; i++) {
            const bx = (i / balCount) * len;
            const bal = new THREE.Mesh(new THREE.BoxGeometry(0.025, railH - 0.14, 0.025), railMat);
            bal.position.set(bx, (railH + 0.12) / 2, 0);
            railGroup.add(bal);
          }

          group.add(railGroup);
          return;
        }

        const wallShape = new THREE.Shape();
        wallShape.moveTo(0, 0);
        wallShape.lineTo(len, 0);
        wallShape.lineTo(len, effectiveWallHeight);
        wallShape.lineTo(0, effectiveWallHeight);
        wallShape.closePath();

        // Carve opening holes into the 2D wall profile
        for (const op of wallOpenings) {
          const u = ((op.x - wall.x1) * dx + (op.z - wall.z1) * dz) / len;
          const halfW = Math.min(op.width / 2, len / 2 - 0.04);
          const u0 = Math.max(0.04, u - halfW);
          const u1 = Math.min(len - 0.04, u + halfW);
          if (u1 - u0 < 0.2) continue;

          const sill = Math.max(0, op.sillHeight);
          const top = Math.min(effectiveWallHeight - 0.05, sill + op.height);
          if (top <= sill + 0.15) continue;

          const hole = new THREE.Path();
          hole.moveTo(u0, sill);
          hole.lineTo(u1, sill);
          hole.lineTo(u1, top);
          hole.lineTo(u0, top);
          hole.closePath();
          wallShape.holes.push(hole);
        }

        const geom = new THREE.ExtrudeGeometry(wallShape, {
          depth: wall.thickness,
          bevelEnabled: false,
        });
        geom.translate(0, 0, -wall.thickness / 2);

        // Pick wall color from nearest touching room
        const midX = (wall.x1 + wall.x2) / 2;
        const midZ = (wall.z1 + wall.z2) / 2;
        const nearRoom = project.rooms.find(
          (r) =>
            midX >= r.x - 0.25 &&
            midX <= r.x + r.width + 0.25 &&
            midZ >= r.z - 0.25 &&
            midZ <= r.z + r.depth + 0.25
        );
        const wallColor = wall.color || (wall.isExterior ? '#e2e8f0' : nearRoom?.wallColor || '#f1f5f9');

        const mesh = new THREE.Mesh(
          geom,
          new THREE.MeshStandardMaterial({
            color: wallColor,
            roughness: 0.85,
            metalness: 0.02,
          })
        );
        mesh.position.set(wall.x1, 0, wall.z1);
        mesh.rotation.y = -angle;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);

        // Dark architectural wall cap when in cutaway mode
        if (cutawayWalls) {
          const cap = new THREE.Mesh(
            new THREE.BoxGeometry(len, 0.02, wall.thickness + 0.01),
            new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5 })
          );
          cap.position.set(midX, effectiveWallHeight + 0.01, midZ);
          cap.rotation.y = -angle;
          group.add(cap);
        }
      };

      for (const wall of project.walls) {
        const attached = project.openings.filter((o) => o.wallId === wall.id);
        buildWallWithCutouts(wall, attached);
      }

      // 3. Door & Window 3D Frames, Glass & Panels
      for (const op of project.openings) {
        const hostWall = project.walls.find((w) => w.id === op.wallId);
        const thick = hostWall ? hostWall.thickness : 0.16;
        const opGroup = new THREE.Group();
        opGroup.position.set(op.x, 0, op.z);
        opGroup.rotation.y = -op.angle;

        const maxH = effectiveWallHeight - 0.04;
        if (op.kind === 'door') {
          const dh = Math.min(op.height, maxH);
          const isGarage = op.subtype === 'garage_door' || op.width >= 2.15;
          const isDouble = !isGarage && (op.subtype === 'double_door' || op.width >= 1.35);

          if (isGarage) {
            const frameMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.55 });
            const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.07, dh, thick + 0.04), frameMat);
            jambL.position.set(-op.width / 2 + 0.035, dh / 2, 0);
            const jambR = jambL.clone();
            jambR.position.x = op.width / 2 - 0.035;
            opGroup.add(jambL, jambR);

            // Sectional paneled garage door
            const panelMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.45, metalness: 0.15 });
            const seamMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.5 });
            const doorLeaf = new THREE.Mesh(
              new THREE.BoxGeometry(op.width - 0.12, dh - 0.04, 0.06),
              panelMat
            );
            doorLeaf.position.set(0, (dh - 0.04) / 2, 0);
            doorLeaf.castShadow = true;
            doorLeaf.receiveShadow = true;
            opGroup.add(doorLeaf);

            for (let s = 1; s <= 3; s++) {
              const seam = new THREE.Mesh(
                new THREE.BoxGeometry(op.width - 0.14, 0.02, 0.07),
                seamMat
              );
              seam.position.set(0, (dh * s) / 4, 0);
              opGroup.add(seam);
            }
          } else {
            const frameMat = new THREE.MeshStandardMaterial({ color: '#5c4028', roughness: 0.6 });
            const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.05, dh, thick + 0.03), frameMat);
            jambL.position.set(-op.width / 2 + 0.025, dh / 2, 0);
            const jambR = jambL.clone();
            jambR.position.x = op.width / 2 - 0.025;
            opGroup.add(jambL, jambR);

            if (!cutawayWalls) {
              const header = new THREE.Mesh(new THREE.BoxGeometry(op.width, 0.06, thick + 0.03), frameMat);
              header.position.set(0, dh - 0.03, 0);
              opGroup.add(header);
            }

            if (isDouble) {
              const leafW = (op.width - 0.12) / 2;
              const leafMat = new THREE.MeshStandardMaterial({ color: '#a47148', roughness: 0.5 });

              const pivotL = new THREE.Group();
              pivotL.position.set(-op.width / 2 + 0.05, 0, 0);
              pivotL.rotation.y = -0.75;
              const leafL = new THREE.Mesh(new THREE.BoxGeometry(leafW, dh - 0.04, 0.045), leafMat);
              leafL.position.set(leafW / 2, (dh - 0.04) / 2, 0);
              leafL.castShadow = true;
              pivotL.add(leafL);

              const pivotR = new THREE.Group();
              pivotR.position.set(op.width / 2 - 0.05, 0, 0);
              pivotR.rotation.y = 0.75;
              const leafR = new THREE.Mesh(new THREE.BoxGeometry(leafW, dh - 0.04, 0.045), leafMat);
              leafR.position.set(-leafW / 2, (dh - 0.04) / 2, 0);
              leafR.castShadow = true;
              pivotR.add(leafR);

              opGroup.add(pivotL, pivotR);
            } else {
              // Open wooden door leaf (angled 50 deg inward for spatial clarity)
              const doorPivot = new THREE.Group();
              doorPivot.position.set(-op.width / 2 + 0.05, 0, 0);
              doorPivot.rotation.y = op.swing === 'right' ? 0.85 : -0.85;
              const leafW = op.width - 0.1;
              const leaf = new THREE.Mesh(
                new THREE.BoxGeometry(leafW, dh - 0.04, 0.045),
                new THREE.MeshStandardMaterial({ color: '#a47148', roughness: 0.5 })
              );
              leaf.position.set(leafW / 2, (dh - 0.04) / 2, 0);
              leaf.castShadow = true;
              const handle = new THREE.Mesh(
                new THREE.SphereGeometry(0.03, 10, 10),
                new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.85, roughness: 0.2 })
              );
              handle.position.set(leafW - 0.1, Math.min(1.0, dh * 0.5), 0.04);
              doorPivot.add(leaf, handle);
              opGroup.add(doorPivot);
            }
          }
        } else {
          // Window frame + reflective glass
          const sill = Math.min(op.sillHeight, maxH - 0.2);
          const wh = Math.max(0.15, Math.min(op.height, maxH - sill));
          const frameMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.4 });
          const sillMesh = new THREE.Mesh(new THREE.BoxGeometry(op.width + 0.08, 0.05, thick + 0.06), frameMat);
          sillMesh.position.set(0, sill + 0.025, 0);
          const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.04, wh, thick * 0.4), frameMat);
          mullion.position.set(0, sill + wh / 2, 0);
          const glass = new THREE.Mesh(
            new THREE.BoxGeometry(op.width - 0.06, wh - 0.04, 0.02),
            new THREE.MeshPhysicalMaterial({
              color: '#bae6fd',
              transparent: true,
              opacity: 0.42,
              roughness: 0.08,
              metalness: 0.1,
              reflectivity: 0.9,
            })
          );
          glass.position.set(0, sill + wh / 2, 0);
          opGroup.add(sillMesh, mullion, glass);
        }

        group.add(opGroup);
      }

      // 4. Interior Furniture
      if (showFurniture) {
        for (const item of project.furniture) {
          const meshGroup = buildFurnitureMesh(item, selectedId === item.id);
          meshGroup.userData = { entityId: item.id, entityKind: 'furniture' };
          group.add(meshGroup);
        }
      }
    }, [project, cutawayWalls, showFurniture, showRoof, selectedId]);

    useEffect(() => {
      applyCameraPreset(presetRef.current);
    }, [project.id]);

    return (
      <div className="relative w-full h-full select-none">
        <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
        {cameraPreset === 'walkthrough' && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-slate-900/85 border border-cyan-500/40 px-4 py-1.5 text-xs text-cyan-200 shadow-lg backdrop-blur">
            Walkthrough Mode: Drag to look around • Use <kbd className="px-1 py-0.5 rounded bg-slate-800">W A S D</kbd> or Arrow keys to walk
          </div>
        )}
      </div>
    );
  }
);

Viewport3D.displayName = 'Viewport3D';
