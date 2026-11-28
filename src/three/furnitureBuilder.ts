import * as THREE from 'three';
import { FurnitureItem } from '../types/floorplan';

function box(
  w: number,
  h: number,
  d: number,
  color: string | number,
  roughness = 0.7,
  metalness = 0.05
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness, metalness })
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds detailed multi-part 3D architectural furniture meshes scaled to the item's dimensions.
 */
export function buildFurnitureMesh(item: FurnitureItem, isSelected: boolean): THREE.Group {
  const group = new THREE.Group();
  const { width: W, depth: D, height: H, type } = item;
  const accent = item.color || '#64748b';

  switch (type) {
    case 'sofa': {
      // Base frame + legs
      const legH = 0.08;
      const base = box(W, 0.22, D, accent, 0.85);
      base.position.y = legH + 0.11;
      group.add(base);

      // Seat cushions
      const cushions = 3;
      const cw = (W - 0.24) / cushions;
      for (let i = 0; i < cushions; i++) {
        const c = box(cw - 0.03, 0.14, D - 0.22, '#64748b', 0.9);
        c.position.set(-W / 2 + 0.12 + cw * (i + 0.5), legH + 0.28, 0.06);
        group.add(c);
      }
      // Backrest
      const back = box(W, H - 0.2, 0.18, accent, 0.85);
      back.position.set(0, legH + 0.22 + (H - 0.2) / 2, -D / 2 + 0.09);
      group.add(back);
      // Armrests
      const armL = box(0.14, 0.44, D, accent, 0.85);
      armL.position.set(-W / 2 + 0.07, legH + 0.22, 0);
      const armR = armL.clone();
      armR.position.x = W / 2 - 0.07;
      group.add(armL, armR);
      break;
    }

    case 'armchair': {
      const base = box(W, 0.26, D, accent, 0.85);
      base.position.y = 0.18;
      const back = box(W, 0.55, 0.16, accent, 0.85);
      back.position.set(0, 0.52, -D / 2 + 0.08);
      const cushion = box(W - 0.22, 0.12, D - 0.18, '#94a3b8', 0.9);
      cushion.position.set(0, 0.36, 0.04);
      const armL = box(0.12, 0.36, D, accent, 0.85);
      armL.position.set(-W / 2 + 0.06, 0.34, 0);
      const armR = armL.clone();
      armR.position.x = W / 2 - 0.06;
      group.add(base, back, cushion, armL, armR);
      break;
    }

    case 'bed':
    case 'single_bed': {
      // Frame
      const frame = box(W, 0.24, D, '#78583e', 0.65);
      frame.position.y = 0.16;
      // Headboard
      const head = box(W, H, 0.1, '#5c4028', 0.6);
      head.position.set(0, H / 2, -D / 2 + 0.05);
      // Mattress
      const mattress = box(W - 0.08, 0.22, D - 0.14, '#f8fafc', 0.9);
      mattress.position.set(0, 0.38, 0.03);
      // Duvet
      const duvet = box(W - 0.06, 0.23, D * 0.65, accent, 0.88);
      duvet.position.set(0, 0.39, D * 0.15);
      group.add(frame, head, mattress, duvet);

      // Pillows
      const pCount = type === 'bed' ? 2 : 1;
      const pw = (W - 0.28) / pCount;
      for (let i = 0; i < pCount; i++) {
        const pil = box(pw - 0.06, 0.1, 0.36, '#ffffff', 0.9);
        pil.position.set(-W / 2 + 0.14 + pw * (i + 0.5), 0.52, -D / 2 + 0.32);
        group.add(pil);
      }
      break;
    }

    case 'dining_table': {
      const top = box(W, 0.06, D, '#8b5e3c', 0.45);
      top.position.y = H - 0.03;
      group.add(top);
      // 4 legs
      const lx = W / 2 - 0.08;
      const lz = D / 2 - 0.08;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = box(0.06, H - 0.06, 0.06, '#5c3d24', 0.5);
          leg.position.set(sx * lx, (H - 0.06) / 2, sz * lz);
          group.add(leg);
        }
      }
      // 4 dining chairs
      const chairPositions: [number, number, number][] = [
        [-W * 0.25, -D / 2 - 0.22, 0],
        [W * 0.25, -D / 2 - 0.22, 0],
        [-W * 0.25, D / 2 + 0.22, Math.PI],
        [W * 0.25, D / 2 + 0.22, Math.PI],
      ];
      for (const [cx, cz, rot] of chairPositions) {
        const chair = new THREE.Group();
        const seat = box(0.42, 0.05, 0.4, '#cbd5e1', 0.7);
        seat.position.y = 0.45;
        const cBack = box(0.42, 0.42, 0.05, '#64748b', 0.7);
        cBack.position.set(0, 0.68, -0.18);
        const cLeg = box(0.36, 0.44, 0.36, '#475569', 0.6);
        cLeg.position.y = 0.22;
        chair.add(seat, cBack, cLeg);
        chair.position.set(cx, 0, cz);
        chair.rotation.y = rot;
        group.add(chair);
      }
      break;
    }

    case 'coffee_table': {
      const top = box(W, 0.05, D, '#9a6b43', 0.4);
      top.position.y = H - 0.025;
      const shelf = box(W - 0.12, 0.03, D - 0.12, '#785032', 0.5);
      shelf.position.y = 0.14;
      group.add(top, shelf);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = box(0.05, H - 0.05, 0.05, '#334155', 0.4, 0.5);
          leg.position.set(sx * (W / 2 - 0.06), (H - 0.05) / 2, sz * (D / 2 - 0.06));
          group.add(leg);
        }
      }
      break;
    }

    case 'tv_console': {
      const cab = box(W, 0.45, D, '#334155', 0.5);
      cab.position.y = 0.26;
      const screen = box(W * 0.76, 0.68, 0.05, '#0f172a', 0.2, 0.3);
      screen.position.set(0, 0.92, -0.05);
      const stand = box(0.28, 0.14, 0.12, '#64748b', 0.3, 0.6);
      stand.position.set(0, 0.55, -0.05);
      group.add(cab, screen, stand);
      break;
    }

    case 'kitchen_counter': {
      const base = box(W, H - 0.05, D, '#e2e8f0', 0.55);
      base.position.y = (H - 0.05) / 2;
      const top = box(W + 0.03, 0.05, D + 0.03, '#475569', 0.25, 0.1);
      top.position.y = H - 0.025;
      const sink = box(0.55, 0.02, 0.4, '#94a3b8', 0.2, 0.75);
      sink.position.set(W * 0.18, H + 0.005, 0);
      group.add(base, top, sink);
      break;
    }

    case 'kitchen_island': {
      const base = box(W, H - 0.05, D, '#f1f5f9', 0.5);
      base.position.y = (H - 0.05) / 2;
      const top = box(W + 0.08, 0.05, D + 0.08, '#cbd5e1', 0.2, 0.08);
      top.position.y = H - 0.025;
      group.add(base, top);
      break;
    }

    case 'fridge': {
      const body = box(W, H, D, '#cbd5e1', 0.3, 0.45);
      body.position.y = H / 2;
      const split = box(W + 0.01, 0.02, 0.02, '#475569', 0.4);
      split.position.set(0, H * 0.65, D / 2);
      const handle = box(0.03, 0.55, 0.04, '#64748b', 0.2, 0.8);
      handle.position.set(-W * 0.36, H * 0.42, D / 2 + 0.02);
      group.add(body, split, handle);
      break;
    }

    case 'stove': {
      const body = box(W, H, D, '#334155', 0.35, 0.4);
      body.position.y = H / 2;
      const glass = box(W * 0.75, H * 0.38, 0.02, '#0f172a', 0.15, 0.2);
      glass.position.set(0, H * 0.42, D / 2 + 0.005);
      group.add(body, glass);
      // 4 burners
      for (const bx of [-0.16, 0.16]) {
        for (const bz of [-0.14, 0.14]) {
          const burner = new THREE.Mesh(
            new THREE.CylinderGeometry(0.09, 0.09, 0.02, 16),
            new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3, metalness: 0.5 })
          );
          burner.position.set(bx, H + 0.01, bz);
          group.add(burner);
        }
      }
      break;
    }

    case 'toilet': {
      const tank = box(W * 0.88, 0.38, 0.18, '#ffffff', 0.25);
      tank.position.set(0, 0.54, -D / 2 + 0.1);
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(W * 0.38, W * 0.3, 0.38, 18),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2 })
      );
      base.position.set(0, 0.19, 0.08);
      base.castShadow = true;
      group.add(tank, base);
      break;
    }

    case 'bathtub': {
      const outer = box(W, H, D, '#ffffff', 0.2);
      outer.position.y = H / 2;
      const water = box(W - 0.18, 0.05, D - 0.18, '#7dd3fc', 0.1, 0.2);
      water.position.y = H - 0.06;
      group.add(outer, water);
      break;
    }

    case 'shower': {
      const tray = box(W, 0.06, D, '#f8fafc', 0.25);
      tray.position.y = 0.03;
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: '#bae6fd',
        transparent: true,
        opacity: 0.32,
        roughness: 0.08,
      });
      const glassFront = new THREE.Mesh(new THREE.BoxGeometry(W, H - 0.06, 0.02), glassMat);
      glassFront.position.set(0, H / 2 + 0.03, D / 2 - 0.01);
      const glassSide = new THREE.Mesh(new THREE.BoxGeometry(0.02, H - 0.06, D), glassMat);
      glassSide.position.set(W / 2 - 0.01, H / 2 + 0.03, 0);
      group.add(tray, glassFront, glassSide);
      break;
    }

    case 'vanity': {
      const cab = box(W, H - 0.08, D, '#cbd5e1', 0.5);
      cab.position.y = (H - 0.08) / 2;
      const top = box(W + 0.02, 0.05, D + 0.02, '#ffffff', 0.2);
      top.position.y = H - 0.05;
      const mirror = box(W * 0.85, 0.75, 0.03, '#bae6fd', 0.05, 0.85);
      mirror.position.set(0, H + 0.45, -D / 2 + 0.02);
      group.add(cab, top, mirror);
      break;
    }

    case 'washer_dryer': {
      const uw = (W - 0.06) / 2;
      for (const sx of [-1, 1]) {
        const unit = box(uw, H, D, '#f8fafc', 0.3, 0.15);
        unit.position.set(sx * (uw / 2 + 0.015), H / 2, 0);
        const drum = new THREE.Mesh(
          new THREE.CylinderGeometry(uw * 0.34, uw * 0.34, 0.03, 20),
          new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.25, metalness: 0.4 })
        );
        drum.rotation.x = Math.PI / 2;
        drum.position.set(unit.position.x, H * 0.48, D / 2 + 0.005);
        group.add(unit, drum);
      }
      break;
    }

    case 'fireplace': {
      const surround = box(W, H, D, '#78716c', 0.85);
      surround.position.y = H / 2;
      const hearth = box(W + 0.2, 0.08, D + 0.25, '#57534e', 0.75);
      hearth.position.set(0, 0.04, 0.08);
      const firebox = box(W * 0.56, H * 0.5, 0.12, '#1c1917', 0.9);
      firebox.position.set(0, H * 0.32, D / 2 - 0.04);
      const ember = box(W * 0.42, 0.1, 0.08, '#f97316', 0.4);
      ember.position.set(0, 0.15, D / 2 - 0.02);
      const mantel = box(W + 0.12, 0.08, D + 0.08, '#78583e', 0.55);
      mantel.position.set(0, H - 0.04, 0.02);
      group.add(surround, hearth, firebox, ember, mantel);
      break;
    }

    case 'desk': {
      const top = box(W, 0.05, D, '#855e42', 0.45);
      top.position.y = H - 0.025;
      const legL = box(0.06, H - 0.05, D - 0.08, '#334155', 0.4, 0.4);
      legL.position.set(-W / 2 + 0.06, (H - 0.05) / 2, 0);
      const legR = legL.clone();
      legR.position.x = W / 2 - 0.06;
      const monitor = box(0.62, 0.36, 0.03, '#0f172a', 0.2, 0.4);
      monitor.position.set(0, H + 0.26, -D * 0.22);
      group.add(top, legL, legR, monitor);
      break;
    }

    case 'wardrobe': {
      const body = box(W, H, D, '#78583e', 0.55);
      body.position.y = H / 2;
      const seam = box(0.02, H - 0.08, 0.02, '#3e2b1d', 0.6);
      seam.position.set(0, H / 2, D / 2 + 0.005);
      group.add(body, seam);
      break;
    }

    case 'plant': {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.13, 0.34, 14),
        new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.75 })
      );
      pot.position.y = 0.17;
      pot.castShadow = true;
      const foliage = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.28, 1),
        new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.85 })
      );
      foliage.position.y = 0.64;
      foliage.scale.set(1, 1.4, 1);
      foliage.castShadow = true;
      group.add(pot, foliage);
      break;
    }

    case 'rug':
    default: {
      const rug = box(W, 0.015, D, accent, 0.95);
      rug.position.y = 0.008;
      group.add(rug);
      break;
    }
  }

  if (isSelected) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(W, D) * 0.55, Math.max(W, D) * 0.62, 32),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.025;
    group.add(ring);
  }

  group.position.set(item.x, 0, item.z);
  group.rotation.y = item.rotation;
  return group;
}
