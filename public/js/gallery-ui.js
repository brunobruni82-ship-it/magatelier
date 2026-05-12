// === MagAtelier Gallery UI ===
// Raycasting, info panel, click-to-zoom

class GalleryUI {
    constructor(camera, galleryControls) {
        this.camera = camera;
        this.galleryControls = galleryControls;
        this.raycaster = new THREE.Raycaster();
        this.center = new THREE.Vector2(0, 0);
        this.artworkMeshes = [];
        this.selectedArtwork = null;
        this.isZoomed = false;

        // Zoom animation state
        this.zoomTween = null;
        this.savedCamPos = new THREE.Vector3();
        this.savedCamRot = new THREE.Euler();

        // DOM elements
        this.infoPanel = document.getElementById('info-panel');
        this.infoTitle = document.getElementById('info-title');
        this.infoArtist = document.getElementById('info-artist');
        this.infoMeta = document.getElementById('info-meta');
        this.infoDesc = document.getElementById('info-description');
        this.infoPrice = document.getElementById('info-price');
        this.infoImage = document.getElementById('info-image');
        this.infoClose = document.getElementById('info-close');
        this.hintText = document.getElementById('hint-text');
        this.crosshair = document.getElementById('crosshair');

        // Hover highlight
        this.hoveredMesh = null;
        this.originalEmissive = new THREE.Color();
    }

    init(artworkMeshes) {
        this.artworkMeshes = artworkMeshes;

        // Click to select artwork (desktop: pointer locked, mobile: always)
        document.addEventListener('click', (e) => {
            if (!this.galleryControls.isLocked()) return;
            if (this.isZoomed) return;
            this._onClick();
        });

        // Mobile interact button (dispatched from joystick +)
        document.addEventListener('mobile-interact', () => {
            if (!this.galleryControls.isLocked()) return;
            if (this.isZoomed) return;
            this._onClick();
        });

        // Close panel
        this.infoClose.addEventListener('click', (e) => {
            e.stopPropagation();
            this.closePanel();
        });

        // ESC closes panel
        document.addEventListener('keydown', (e) => {
            if (e.code === 'Escape' && this.isZoomed) {
                e.preventDefault();
                this.closePanel();
            }
        });
    }

    update() {
        if (!this.galleryControls.isLocked() || this.isZoomed) {
            if (this.hoveredMesh) this._unhighlight();
            return;
        }

        // Raycast from center of screen
        this.raycaster.setFromCamera(this.center, this.camera);
        const intersects = this.raycaster.intersectObjects(this.artworkMeshes);

        if (intersects.length > 0 && intersects[0].distance < 5) {
            const mesh = intersects[0].object;
            if (this.hoveredMesh !== mesh) {
                if (this.hoveredMesh) this._unhighlight();
                this._highlight(mesh);
            }
            this.crosshair.style.color = 'rgba(201,169,110,0.9)';
            this.crosshair.style.transform = 'translate(-50%,-50%) scale(1.3)';
            const action = this.galleryControls.isMobileMode() ? 'Tap +' : 'Click';
            this.hintText.textContent = action + ' to view: ' + (mesh.userData.title || 'Artwork');
        } else {
            if (this.hoveredMesh) this._unhighlight();
            this.crosshair.style.color = 'rgba(255,255,255,0.5)';
            this.crosshair.style.transform = 'translate(-50%,-50%) scale(1)';
            const defaultHint = this.galleryControls.isMobileMode()
                ? 'Aim at a painting and tap + to view'
                : 'Click on a painting to view details';
            this.hintText.textContent = defaultHint;
        }
    }

    _onClick() {
        this.raycaster.setFromCamera(this.center, this.camera);
        const intersects = this.raycaster.intersectObjects(this.artworkMeshes);

        if (intersects.length > 0 && intersects[0].distance < 5) {
            const data = intersects[0].object.userData;
            this._showPanel(data);
        }
    }

    _showPanel(data) {
        this.selectedArtwork = data;
        this.isZoomed = true;

        // Populate panel
        this.infoTitle.textContent = data.title || 'Untitled';
        this.infoArtist.textContent = data.artist || 'Unknown Artist';

        const metaParts = [];
        if (data.year) metaParts.push(String(data.year));
        if (data.medium) metaParts.push(data.medium);
        this.infoMeta.textContent = metaParts.join(' | ');

        this.infoDesc.textContent = data.description || '';
        this.infoPrice.textContent = data.price || '';

        if (data.image) {
            const src = data.image.startsWith('sample-') ? '' : 'uploads/' + data.image;
            if (src) {
                this.infoImage.src = src;
                this.infoImage.parentElement.style.display = 'block';
            } else {
                this.infoImage.parentElement.style.display = 'none';
            }
        }

        // Show panel
        this.infoPanel.classList.remove('hidden');
        this.infoPanel.classList.add('visible');

        // Release controls but keep HUD visible
        this.galleryControls.unlock();
        document.getElementById('hud').style.display = 'block';
        document.getElementById('blocker').classList.add('hidden');
        if (document.getElementById('mobile-blocker')) {
            document.getElementById('mobile-blocker').classList.add('hidden');
        }
        this.crosshair.style.display = 'none';
    }

    closePanel() {
        this.isZoomed = false;
        this.selectedArtwork = null;
        this.infoPanel.classList.remove('visible');
        this.infoPanel.classList.add('hidden');
        this.crosshair.style.display = 'block';

        // Re-lock controls (works for both desktop and mobile)
        setTimeout(() => {
            this.galleryControls.lock();
        }, 100);
    }

    _highlight(mesh) {
        this.hoveredMesh = mesh;
        this.originalEmissive.copy(mesh.material.emissive || new THREE.Color(0));
        mesh.material.emissive = new THREE.Color(0x332200);
        mesh.material.emissiveIntensity = 0.15;
    }

    _unhighlight() {
        if (!this.hoveredMesh) return;
        this.hoveredMesh.material.emissive = this.originalEmissive.clone();
        this.hoveredMesh.material.emissiveIntensity = 0;
        this.hoveredMesh = null;
    }
}
