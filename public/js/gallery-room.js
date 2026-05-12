// === MagAtelier 3D Gallery Room ===
// Builds the photorealistic gallery room: floor, walls, ceiling, molding, benches

class GalleryRoom {
    constructor(scene, settings) {
        this.scene = scene;
        this.w = settings.roomWidth || 12;
        this.l = settings.roomLength || 30;
        this.h = settings.roomHeight || 5;
        this.wallColor = new THREE.Color(settings.wallColor || '#f5f0eb');
        this.group = new THREE.Group();
        this.colliders = []; // AABB for collision
    }

    build() {
        this.buildFloor();
        this.buildCeiling();
        this.buildWalls();
        this.buildCrownMolding();
        this.buildBaseboards();
        this.buildBenches();
        this.buildTrackLighting();
        this.scene.add(this.group);
    }

    // --- Procedural parquet texture ---
    _generateParquetTexture(size, isNormal) {
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const ctx = c.getContext('2d');

        if (isNormal) {
            ctx.fillStyle = '#8080ff';
            ctx.fillRect(0, 0, size, size);
        }

        const plankW = size / 8;
        const plankH = size / 2;

        for (let row = 0; row < Math.ceil(size / plankH) + 1; row++) {
            for (let col = 0; col < Math.ceil(size / plankW) + 1; col++) {
                const x = col * plankW + (row % 2 ? plankW * 0.5 : 0);
                const y = row * plankH;

                if (!isNormal) {
                    // Wood base color with variation
                    const hue = 25 + Math.random() * 10;
                    const sat = 35 + Math.random() * 15;
                    const light = 32 + Math.random() * 12;
                    ctx.fillStyle = `hsl(${hue}, ${sat}%, ${light}%)`;
                    ctx.fillRect(x, y, plankW - 1, plankH - 1);

                    // Wood grain lines
                    ctx.strokeStyle = `hsla(${hue}, ${sat - 5}%, ${light - 8}%, 0.3)`;
                    ctx.lineWidth = 0.5;
                    for (let g = 0; g < 6; g++) {
                        const gy = y + (plankH / 7) * (g + 0.5 + Math.random() * 0.5);
                        ctx.beginPath();
                        ctx.moveTo(x + 2, gy);
                        ctx.bezierCurveTo(
                            x + plankW * 0.3, gy + Math.random() * 2 - 1,
                            x + plankW * 0.7, gy + Math.random() * 2 - 1,
                            x + plankW - 3, gy
                        );
                        ctx.stroke();
                    }

                    // Plank gap
                    ctx.strokeStyle = 'rgba(0,0,0,0.15)';
                    ctx.lineWidth = 1;
                    ctx.strokeRect(x, y, plankW - 1, plankH - 1);
                } else {
                    // Normal map: subtle height per plank
                    const n = 128 + Math.floor(Math.random() * 10 - 5);
                    ctx.fillStyle = `rgb(${n},${n},255)`;
                    ctx.fillRect(x, y, plankW - 1, plankH - 1);
                    // Gap normal
                    ctx.fillStyle = 'rgb(100,100,200)';
                    ctx.fillRect(x, y, plankW, 1);
                    ctx.fillRect(x, y, 1, plankH);
                }
            }
        }

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(4, 8);
        if (!isNormal) tex.encoding = THREE.sRGBEncoding;
        return tex;
    }

    // --- Procedural wall normal ---
    _generateWallNormal(size) {
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#8080ff';
        ctx.fillRect(0, 0, size, size);

        // Subtle plaster noise
        const imgData = ctx.getImageData(0, 0, size, size);
        for (let i = 0; i < imgData.data.length; i += 4) {
            const n = Math.random() * 6 - 3;
            imgData.data[i] = 128 + n;
            imgData.data[i + 1] = 128 + n;
            imgData.data[i + 2] = 255;
        }
        ctx.putImageData(imgData, 0, 0);

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(2, 2);
        return tex;
    }

    buildFloor() {
        const geo = new THREE.PlaneGeometry(this.w, this.l, 1, 1);
        const diffuse = this._generateParquetTexture(1024, false);
        const normal = this._generateParquetTexture(512, true);

        const mat = new THREE.MeshStandardMaterial({
            map: diffuse,
            normalMap: normal,
            normalScale: new THREE.Vector2(0.3, 0.3),
            roughness: 0.55,
            metalness: 0.0,
            envMapIntensity: 0.3
        });

        const floor = new THREE.Mesh(geo, mat);
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        this.group.add(floor);

        // Subtle reflection layer
        const reflGeo = new THREE.PlaneGeometry(this.w, this.l);
        const reflMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.04,
            roughness: 0.1,
            metalness: 0.8
        });
        const refl = new THREE.Mesh(reflGeo, reflMat);
        refl.rotation.x = -Math.PI / 2;
        refl.position.y = 0.001;
        this.group.add(refl);
    }

    buildCeiling() {
        const geo = new THREE.PlaneGeometry(this.w, this.l);
        const mat = new THREE.MeshStandardMaterial({
            color: 0xeae6e0,
            roughness: 0.85,
            metalness: 0
        });
        const ceil = new THREE.Mesh(geo, mat);
        ceil.rotation.x = Math.PI / 2;
        ceil.position.y = this.h;
        this.group.add(ceil);
    }

    buildWalls() {
        const wallNormal = this._generateWallNormal(512);
        const wallMat = new THREE.MeshStandardMaterial({
            color: this.wallColor,
            roughness: 0.9,
            metalness: 0,
            normalMap: wallNormal,
            normalScale: new THREE.Vector2(0.15, 0.15)
        });

        const hw = this.w / 2;
        const hl = this.l / 2;

        // Left wall
        this._addWall(wallMat, this.l, this.h, [-hw, this.h / 2, 0], [0, Math.PI / 2, 0]);
        // Right wall
        this._addWall(wallMat, this.l, this.h, [hw, this.h / 2, 0], [0, -Math.PI / 2, 0]);
        // Back wall
        this._addWall(wallMat, this.w, this.h, [0, this.h / 2, -hl], [0, 0, 0]);
        // Front wall (with entry opening)
        this._buildFrontWall(wallMat, hw, hl);
    }

    _addWall(mat, width, height, pos, rot) {
        const geo = new THREE.PlaneGeometry(width, height);
        const wall = new THREE.Mesh(geo, mat);
        wall.position.set(pos[0], pos[1], pos[2]);
        wall.rotation.set(rot[0], rot[1], rot[2]);
        wall.receiveShadow = true;
        this.group.add(wall);

        // Collision AABB
        wall.geometry.computeBoundingBox();
        wall.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(wall);
        // Expand thin walls for reliable collision
        const min = box.min, max = box.max;
        if (max.x - min.x < 0.2) { min.x -= 0.1; max.x += 0.1; }
        if (max.z - min.z < 0.2) { min.z -= 0.1; max.z += 0.1; }
        this.colliders.push(new THREE.Box3(min, max));
    }

    _buildFrontWall(mat, hw, hl) {
        const doorW = 2.5;
        const doorH = 3.5;

        // Left section
        const lw = hw - doorW / 2;
        if (lw > 0) {
            this._addWall(mat, lw, this.h, [-(doorW / 2 + lw / 2), this.h / 2, hl], [0, Math.PI, 0]);
        }
        // Right section
        if (lw > 0) {
            this._addWall(mat, lw, this.h, [(doorW / 2 + lw / 2), this.h / 2, hl], [0, Math.PI, 0]);
        }
        // Top section above door
        const topH = this.h - doorH;
        if (topH > 0) {
            this._addWall(mat, doorW, topH, [0, doorH + topH / 2, hl], [0, Math.PI, 0]);
        }
    }

    buildCrownMolding() {
        const profile = new THREE.Shape();
        profile.moveTo(0, 0);
        profile.quadraticCurveTo(0.06, 0, 0.08, 0.03);
        profile.quadraticCurveTo(0.10, 0.06, 0.12, 0.10);
        profile.lineTo(0.14, 0.14);
        profile.lineTo(0, 0.14);
        profile.lineTo(0, 0);

        const moldMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.3,
            metalness: 0
        });

        const hw = this.w / 2;
        const hl = this.l / 2;
        const y = this.h - 0.14;

        // Left wall molding
        this._extrudeMolding(profile, moldMat, this.l, [-hw, y, hl], [0, -Math.PI / 2, 0]);
        // Right wall molding
        this._extrudeMolding(profile, moldMat, this.l, [hw, y, -hl], [0, Math.PI / 2, 0]);
        // Back wall molding
        this._extrudeMolding(profile, moldMat, this.w, [-hw, y, -hl], [0, 0, 0]);
        // Front wall molding
        this._extrudeMolding(profile, moldMat, this.w, [hw, y, hl], [0, Math.PI, 0]);
    }

    _extrudeMolding(profile, mat, length, pos, rot) {
        const geo = new THREE.ExtrudeGeometry(profile, { steps: 1, depth: length, bevelEnabled: false });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(pos[0], pos[1], pos[2]);
        mesh.rotation.set(rot[0], rot[1], rot[2]);
        this.group.add(mesh);
    }

    buildBaseboards() {
        const bbMat = new THREE.MeshStandardMaterial({
            color: 0xf0ebe3,
            roughness: 0.4,
            metalness: 0
        });

        const profile = new THREE.Shape();
        profile.moveTo(0, 0);
        profile.lineTo(0.04, 0);
        profile.lineTo(0.04, 0.12);
        profile.quadraticCurveTo(0.04, 0.15, 0.02, 0.15);
        profile.lineTo(0, 0.15);
        profile.lineTo(0, 0);

        const hw = this.w / 2;
        const hl = this.l / 2;

        this._extrudeMolding(profile, bbMat, this.l, [-hw, 0, hl], [0, -Math.PI / 2, 0]);
        this._extrudeMolding(profile, bbMat, this.l, [hw, 0, -hl], [0, Math.PI / 2, 0]);
        this._extrudeMolding(profile, bbMat, this.w, [-hw, 0, -hl], [0, 0, 0]);
        this._extrudeMolding(profile, bbMat, this.w, [hw, 0, hl], [0, Math.PI, 0]);
    }

    buildBenches() {
        const benchMat = new THREE.MeshStandardMaterial({ color: 0x2c1e12, roughness: 0.6, metalness: 0.05 });
        const cushionMat = new THREE.MeshStandardMaterial({ color: 0x1a1520, roughness: 0.85, metalness: 0 });

        const positions = [
            [0, 0, -this.l * 0.2],
            [0, 0, this.l * 0.15]
        ];

        positions.forEach(p => {
            const bench = this._buildBench(benchMat, cushionMat);
            bench.position.set(p[0], p[1], p[2]);
            this.group.add(bench);

            // Collision box
            const box = new THREE.Box3(
                new THREE.Vector3(p[0] - 0.9, 0, p[2] - 0.25),
                new THREE.Vector3(p[0] + 0.9, 0.55, p[2] + 0.25)
            );
            this.colliders.push(box);
        });
    }

    _buildBench(woodMat, cushMat) {
        const g = new THREE.Group();

        // Seat
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.45), cushMat);
        seat.position.y = 0.48;
        seat.castShadow = true;
        seat.receiveShadow = true;
        g.add(seat);

        // Frame
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.04, 0.5), woodMat);
        frame.position.y = 0.44;
        frame.castShadow = true;
        g.add(frame);

        // Legs
        const legGeo = new THREE.BoxGeometry(0.06, 0.44, 0.06);
        const legPositions = [
            [-0.75, 0.22, -0.18], [-0.75, 0.22, 0.18],
            [0.75, 0.22, -0.18], [0.75, 0.22, 0.18]
        ];
        legPositions.forEach(lp => {
            const leg = new THREE.Mesh(legGeo, woodMat);
            leg.position.set(lp[0], lp[1], lp[2]);
            leg.castShadow = true;
            g.add(leg);
        });

        // Cross brace
        const brace = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.04, 0.04), woodMat);
        brace.position.set(0, 0.15, 0);
        g.add(brace);

        return g;
    }

    buildTrackLighting() {
        // Ceiling track rail (decorative)
        const trackMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.3, metalness: 0.8 });

        // Left track
        const trackGeo = new THREE.BoxGeometry(0.04, 0.03, this.l - 2);
        const leftTrack = new THREE.Mesh(trackGeo, trackMat);
        leftTrack.position.set(-this.w / 2 + 1.2, this.h - 0.02, 0);
        this.group.add(leftTrack);

        // Right track
        const rightTrack = new THREE.Mesh(trackGeo, trackMat);
        rightTrack.position.set(this.w / 2 - 1.2, this.h - 0.02, 0);
        this.group.add(rightTrack);
    }

    // Get wall positions for artwork placement
    getWallSlots() {
        const hw = this.w / 2;
        const hl = this.l / 2;
        const slots = [];
        const hangHeight = this.h * 0.48; // Eye level

        // Left wall slots
        const numSide = Math.floor(this.l / 4);
        const sideSpacing = this.l / (numSide + 1);
        for (let i = 0; i < numSide; i++) {
            slots.push({
                wall: 'left',
                position: new THREE.Vector3(-hw + 0.06, hangHeight, -hl + sideSpacing * (i + 1)),
                rotation: new THREE.Euler(0, Math.PI / 2, 0),
                spotOffset: new THREE.Vector3(-hw + 1.2, this.h - 0.15, -hl + sideSpacing * (i + 1))
            });
        }

        // Right wall slots
        for (let i = 0; i < numSide; i++) {
            slots.push({
                wall: 'right',
                position: new THREE.Vector3(hw - 0.06, hangHeight, -hl + sideSpacing * (i + 1)),
                rotation: new THREE.Euler(0, -Math.PI / 2, 0),
                spotOffset: new THREE.Vector3(hw - 1.2, this.h - 0.15, -hl + sideSpacing * (i + 1))
            });
        }

        // Back wall slots
        const numBack = Math.floor(this.w / 4);
        const backSpacing = this.w / (numBack + 1);
        for (let i = 0; i < numBack; i++) {
            slots.push({
                wall: 'back',
                position: new THREE.Vector3(-hw + backSpacing * (i + 1), hangHeight, -hl + 0.06),
                rotation: new THREE.Euler(0, 0, 0),
                spotOffset: new THREE.Vector3(-hw + backSpacing * (i + 1), this.h - 0.15, -hl + 1.5)
            });
        }

        return slots;
    }
}
