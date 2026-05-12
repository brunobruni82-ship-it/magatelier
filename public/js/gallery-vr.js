// === MagAtelier VR Mode ===
// WebXR integration with inline VRButton (r128 has no legacy VRButton)

class GalleryVR {
    constructor(renderer, scene, camera) {
        this.renderer = renderer;
        this.scene = scene;
        this.camera = camera;
        this.xrSession = null;
        this.button = null;
    }

    init() {
        if (!('xr' in navigator)) return;

        navigator.xr.isSessionSupported('immersive-vr').then(supported => {
            if (supported) {
                this._createButton();
                this.renderer.xr.enabled = true;
            }
        }).catch(() => {});
    }

    _createButton() {
        const btn = document.createElement('button');
        btn.textContent = 'ENTER VR';
        btn.style.cssText = `
            padding: 12px 28px;
            background: rgba(201,169,110,0.2);
            border: 1px solid rgba(201,169,110,0.5);
            color: #c9a96e;
            font-family: 'Inter', sans-serif;
            font-size: 0.85rem;
            font-weight: 600;
            letter-spacing: 0.1em;
            border-radius: 30px;
            cursor: pointer;
            transition: all 0.2s;
        `;
        btn.addEventListener('mouseenter', () => {
            btn.style.background = 'rgba(201,169,110,0.35)';
        });
        btn.addEventListener('mouseleave', () => {
            btn.style.background = 'rgba(201,169,110,0.2)';
        });
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggleVR();
        });

        document.getElementById('vr-container').appendChild(btn);
        this.button = btn;
    }

    async toggleVR() {
        if (this.xrSession) {
            this.xrSession.end();
            return;
        }
        try {
            const session = await navigator.xr.requestSession('immersive-vr', {
                optionalFeatures: ['local-floor', 'bounded-floor']
            });
            this.renderer.xr.setSession(session);
            this.xrSession = session;
            this.button.textContent = 'EXIT VR';

            session.addEventListener('end', () => {
                this.xrSession = null;
                this.button.textContent = 'ENTER VR';
            });
        } catch (e) {
            console.warn('VR session failed:', e);
        }
    }
}
