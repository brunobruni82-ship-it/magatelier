// === MagAtelier Artwork Display System ===
// Loads artworks from API, creates frames, canvases, spotlights, labels

class GalleryArtworks {
    constructor(scene, room) {
        this.scene = scene;
        this.room = room;
        this.artworkMeshes = []; // For raycasting
        this.spotlights = [];
        this.artworksData = [];
        this.textureLoader = new THREE.TextureLoader();
    }

    async loadArtworks() {
        try {
            const res = await fetch('api/artworks');
            this.artworksData = await res.json();
        } catch (e) {
            console.warn('Could not load artworks:', e);
            this.artworksData = [];
        }
        this.placeArtworks();
    }

    placeArtworks() {
        const slots = this.room.getWallSlots();
        const artworks = this.artworksData;

        artworks.forEach((art, i) => {
            if (i >= slots.length) return;
            const slot = slots[i];
            this._createArtwork(art, slot);
        });
    }

    _createArtwork(data, slot) {
        const group = new THREE.Group();

        // Determine artwork dimensions (max 1.8m wide, 1.5m tall)
        let aw = 1.4, ah = 1.1;
        if (data.width && data.height) {
            const aspect = data.width / data.height;
            if (aspect > 1) { aw = Math.min(1.8, 1.4); ah = aw / aspect; }
            else { ah = Math.min(1.5, 1.3); aw = ah * aspect; }
        }

        // Frame
        const frameDepth = 0.06;
        const frameW = 0.07;
        const frame = this._buildFrame(aw, ah, frameW, frameDepth);
        group.add(frame);

        // Inner mat
        const matW = 0.04;
        const matGeo = new THREE.PlaneGeometry(aw + matW * 2, ah + matW * 2);
        const matMat = new THREE.MeshStandardMaterial({ color: 0xf5f0e8, roughness: 0.9 });
        const mat = new THREE.Mesh(matGeo, matMat);
        mat.position.z = frameDepth / 2 - 0.002;
        group.add(mat);

        // Canvas with artwork image
        const canvasGeo = new THREE.PlaneGeometry(aw, ah);
        const canvasMat = new THREE.MeshStandardMaterial({
            color: 0xcccccc,
            roughness: 0.75,
            metalness: 0
        });

        // Load texture
        const imgUrl = data.image.startsWith('sample-')
            ? this._generateSampleTexture(data)
            : 'uploads/' + data.image;

        if (data.image.startsWith('sample-')) {
            canvasMat.map = this._generateSampleTexture(data);
            canvasMat.needsUpdate = true;
        } else {
            this.textureLoader.load('uploads/' + data.image, (tex) => {
                tex.encoding = THREE.sRGBEncoding;
                canvasMat.map = tex;
                canvasMat.color.set(0xffffff);
                canvasMat.needsUpdate = true;
            });
        }

        const canvas = new THREE.Mesh(canvasGeo, canvasMat);
        canvas.position.z = frameDepth / 2 - 0.001;
        canvas.userData = data;
        this.artworkMeshes.push(canvas);
        group.add(canvas);

        // Label plate
        const label = this._buildLabel(data, aw);
        label.position.y = -(ah / 2 + frameW + 0.15);
        label.position.z = 0.01;
        group.add(label);

        // Position group
        group.position.copy(slot.position);
        group.rotation.copy(slot.rotation);
        this.scene.add(group);

        // Spotlight
        this._addSpotlight(slot, group.position);
    }

    _buildFrame(aw, ah, frameW, depth) {
        const outerW = aw + frameW * 2;
        const outerH = ah + frameW * 2;

        // Outer frame shape with inner cutout
        const shape = new THREE.Shape();
        shape.moveTo(-outerW / 2, -outerH / 2);
        shape.lineTo(outerW / 2, -outerH / 2);
        shape.lineTo(outerW / 2, outerH / 2);
        shape.lineTo(-outerW / 2, outerH / 2);
        shape.lineTo(-outerW / 2, -outerH / 2);

        const hole = new THREE.Path();
        hole.moveTo(-aw / 2, -ah / 2);
        hole.lineTo(-aw / 2, ah / 2);
        hole.lineTo(aw / 2, ah / 2);
        hole.lineTo(aw / 2, -ah / 2);
        hole.lineTo(-aw / 2, -ah / 2);
        shape.holes.push(hole);

        const geo = new THREE.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
        const mat = new THREE.MeshStandardMaterial({
            color: 0x2a1f14,
            roughness: 0.45,
            metalness: 0.05
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        return mesh;
    }

    _buildLabel(data, artWidth) {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 96;
        const ctx = c.getContext('2d');

        // Background
        ctx.fillStyle = '#f5f0e8';
        ctx.fillRect(0, 0, 512, 96);
        ctx.fillStyle = '#d4cfc5';
        ctx.fillRect(0, 0, 512, 1);
        ctx.fillRect(0, 95, 512, 1);

        // Title
        ctx.fillStyle = '#1a1a2e';
        ctx.font = 'bold 22px Georgia, serif';
        ctx.textAlign = 'center';
        const title = data.title || 'Untitled';
        ctx.fillText(title.length > 30 ? title.slice(0, 30) + '...' : title, 256, 35);

        // Artist
        ctx.fillStyle = '#6b6560';
        ctx.font = '16px Inter, sans-serif';
        ctx.fillText(data.artist || 'Unknown', 256, 60);

        // Year
        if (data.year) {
            ctx.fillStyle = '#9a948e';
            ctx.font = 'italic 14px Georgia, serif';
            ctx.fillText(String(data.year), 256, 82);
        }

        const tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding;
        const labelW = Math.min(artWidth * 0.6, 0.5);
        const labelH = labelW * (96 / 512);
        const geo = new THREE.PlaneGeometry(labelW, labelH);
        const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, metalness: 0.3 });
        return new THREE.Mesh(geo, mat);
    }

    _addSpotlight(slot, artPos) {
        const spot = new THREE.SpotLight(0xfff5e6, 2.0, 10, Math.PI / 7, 0.6, 2);
        spot.position.copy(slot.spotOffset);
        spot.target.position.copy(artPos);
        spot.castShadow = true;
        spot.shadow.mapSize.set(512, 512);
        spot.shadow.bias = -0.0002;
        spot.shadow.normalBias = 0.02;

        this.scene.add(spot);
        this.scene.add(spot.target);
        this.spotlights.push(spot);

        // Fixture head (decorative cylinder on track)
        const fixGeo = new THREE.CylinderGeometry(0.04, 0.06, 0.12, 8);
        const fixMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.3, metalness: 0.8 });
        const fixture = new THREE.Mesh(fixGeo, fixMat);
        fixture.position.copy(slot.spotOffset);
        // Aim fixture at artwork
        fixture.lookAt(artPos);
        fixture.rotateX(Math.PI / 2);
        this.scene.add(fixture);
    }

    // Generate colored sample texture for demo artworks
    _generateSampleTexture(data) {
        const c = document.createElement('canvas');
        c.width = 800;
        c.height = 600;
        const ctx = c.getContext('2d');

        // Artistic gradient background based on title
        const colors = {
            'Starry Night': ['#0a1628', '#1a3a5c', '#3a5a8c', '#8ab4f8', '#f0d060'],
            'The Persistence of Memory': ['#c8a050', '#a08040', '#607030', '#304020', '#806020'],
            'Girl with a Pearl Earring': ['#1a1a2e', '#2a2a4e', '#4a4a6e', '#d4c8a0', '#f0e8d0'],
            'The Great Wave off Kanagawa': ['#1a3050', '#2a5080', '#f0f0f0', '#3070a0', '#102040'],
            'Water Lilies': ['#2a5040', '#3a7060', '#5a9070', '#8ab890', '#d0e8d0'],
            'The Birth of Venus': ['#4080a0', '#60a0c0', '#f0d8c0', '#d0a080', '#80c0d0']
        };

        const palette = colors[data.title] || ['#444', '#666', '#888', '#aaa', '#ccc'];

        // Background gradient
        const grad = ctx.createLinearGradient(0, 0, 800, 600);
        palette.forEach((c, i) => grad.addColorStop(i / (palette.length - 1), c));
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 800, 600);

        // Abstract shapes
        for (let i = 0; i < 30; i++) {
            ctx.globalAlpha = 0.1 + Math.random() * 0.15;
            ctx.fillStyle = palette[Math.floor(Math.random() * palette.length)];
            ctx.beginPath();
            const x = Math.random() * 800;
            const y = Math.random() * 600;
            const r = 20 + Math.random() * 100;
            ctx.ellipse(x, y, r, r * (0.5 + Math.random()), Math.random() * Math.PI, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Title overlay
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(0, 240, 800, 120);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 36px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText(data.title || 'Artwork', 400, 295);
        ctx.font = '20px Inter, sans-serif';
        ctx.fillStyle = '#ddd';
        ctx.fillText(data.artist || '', 400, 330);

        const tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding;
        return tex;
    }
}
