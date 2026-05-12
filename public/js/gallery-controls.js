// === MagAtelier First-Person Controls ===
// Desktop: PointerLockControls + WASD
// Mobile: VirtualJoystick (left=move, right=look)

class GalleryControls {
    constructor(camera, domElement, room) {
        this.camera = camera;
        this.domElement = domElement;
        this.room = room;

        this.velocity = new THREE.Vector3();
        this.direction = new THREE.Vector3();
        this.playerHeight = 1.7;
        this.moveSpeed = 5.0;
        this.damping = 8.0;
        this.collisionRadius = 0.35;

        this.move = { forward: false, backward: false, left: false, right: false };
        this.locked = false;

        // Detect touch device
        this.isMobile = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

        // Desktop: PointerLockControls
        this.controls = null;

        // Mobile: joystick + manual euler rotation
        this.joystick = null;
        this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
        this.lookSpeed = 2.0;
        this.pitchMin = -Math.PI / 3;  // look down limit
        this.pitchMax = Math.PI / 3;   // look up limit

        this._onKeyDown = this._onKeyDown.bind(this);
        this._onKeyUp = this._onKeyUp.bind(this);
    }

    init() {
        // Set initial position (near entrance)
        this.camera.position.set(0, this.playerHeight, this.room.l / 2 - 2);

        if (this.isMobile) {
            this._initMobile();
        } else {
            this._initDesktop();
        }
    }

    // ==================== DESKTOP ====================

    _initDesktop() {
        this.controls = new THREE.PointerLockControls(this.camera, this.domElement);

        document.addEventListener('keydown', this._onKeyDown);
        document.addEventListener('keyup', this._onKeyUp);

        const blocker = document.getElementById('blocker');
        const hud = document.getElementById('hud');

        blocker.addEventListener('click', () => {
            this.controls.lock();
        });

        this.controls.addEventListener('lock', () => {
            blocker.classList.add('hidden');
            hud.style.display = 'block';
            this.locked = true;
        });

        this.controls.addEventListener('unlock', () => {
            const infoPanel = document.getElementById('info-panel');
            if (!infoPanel.classList.contains('visible')) {
                blocker.classList.remove('hidden');
                hud.style.display = 'none';
            }
            this.locked = false;
        });
    }

    // ==================== MOBILE ====================

    _initMobile() {
        // Hide desktop blocker, show mobile blocker
        const blocker = document.getElementById('blocker');
        const mobileBlocker = document.getElementById('mobile-blocker');
        const hud = document.getElementById('hud');

        blocker.style.display = 'none';

        // Mobile blocker tap to enter
        if (mobileBlocker) {
            mobileBlocker.addEventListener('touchstart', (e) => {
                e.preventDefault();
                mobileBlocker.classList.add('hidden');
                hud.style.display = 'block';
                this.locked = true;
                if (this.joystick) this.joystick.show();
            });
        }

        // Create joystick
        this.joystick = new VirtualJoystick();
        this.joystick.init();
        this.joystick.hide(); // hidden until entering

        // Interact button taps center-screen raycast
        this.joystick.onInteract = () => {
            // Dispatch a custom event for gallery-ui to handle
            document.dispatchEvent(new CustomEvent('mobile-interact'));
        };

        // Initialize camera euler from current rotation
        this.euler.setFromQuaternion(this.camera.quaternion);

        // Hide crosshair on mobile, show tap icon
        const crosshair = document.getElementById('crosshair');
        if (crosshair) crosshair.innerHTML = '&#9678;'; // circle target

        // Adjust hint text
        const hint = document.getElementById('hint-text');
        if (hint) hint.textContent = 'Tap + to interact with paintings';
    }

    // ==================== UPDATE ====================

    update(delta) {
        if (!this.locked) return;

        if (this.isMobile) {
            this._updateMobile(delta);
        } else {
            this._updateDesktop(delta);
        }
    }

    _updateDesktop(delta) {
        // Apply damping
        this.velocity.x -= this.velocity.x * this.damping * delta;
        this.velocity.z -= this.velocity.z * this.damping * delta;

        // Direction from keyboard
        this.direction.z = Number(this.move.forward) - Number(this.move.backward);
        this.direction.x = Number(this.move.right) - Number(this.move.left);
        this.direction.normalize();

        const speed = this.moveSpeed * delta;
        if (this.move.forward || this.move.backward) this.velocity.z -= this.direction.z * speed * this.damping;
        if (this.move.left || this.move.right) this.velocity.x -= this.direction.x * speed * this.damping;

        // Camera-relative movement
        const moveRight = new THREE.Vector3();
        this.controls.getObject().getWorldDirection(moveRight);
        const forward = new THREE.Vector3(moveRight.x, 0, moveRight.z).normalize();
        const right = new THREE.Vector3(-forward.z, 0, forward.x);

        const dx = -(right.x * this.velocity.x + forward.x * this.velocity.z) * delta;
        const dz = -(right.z * this.velocity.x + forward.z * this.velocity.z) * delta;

        // Collision per axis
        const testX = this.camera.position.x + dx;
        if (!this._collides(testX, this.camera.position.z)) {
            this.camera.position.x = testX;
        } else {
            this.velocity.x = 0;
        }

        const testZ = this.camera.position.z + dz;
        if (!this._collides(this.camera.position.x, testZ)) {
            this.camera.position.z = testZ;
        } else {
            this.velocity.z = 0;
        }

        this.camera.position.y = this.playerHeight;
    }

    _updateMobile(delta) {
        if (!this.joystick) return;

        // --- Camera rotation from right joystick ---
        if (this.joystick.lookX !== 0 || this.joystick.lookY !== 0) {
            this.euler.setFromQuaternion(this.camera.quaternion);
            this.euler.y -= this.joystick.lookX * this.lookSpeed * delta;
            this.euler.x -= this.joystick.lookY * this.lookSpeed * delta;
            this.euler.x = Math.max(this.pitchMin, Math.min(this.pitchMax, this.euler.x));
            this.camera.quaternion.setFromEuler(this.euler);
        }

        // --- Movement from left joystick ---
        const jx = this.joystick.moveX;
        const jy = this.joystick.moveY;

        if (Math.abs(jx) > 0 || Math.abs(jy) > 0) {
            // Get camera forward/right on XZ plane
            const camDir = new THREE.Vector3();
            this.camera.getWorldDirection(camDir);
            const forward = new THREE.Vector3(camDir.x, 0, camDir.z).normalize();
            const right = new THREE.Vector3(-forward.z, 0, forward.x);

            // jy: negative = joystick up = move forward
            const speed = this.moveSpeed * delta;
            const dx = (right.x * jx - forward.x * jy) * speed;
            const dz = (right.z * jx - forward.z * jy) * speed;

            // Collision per axis
            const testX = this.camera.position.x + dx;
            if (!this._collides(testX, this.camera.position.z)) {
                this.camera.position.x = testX;
            }

            const testZ = this.camera.position.z + dz;
            if (!this._collides(this.camera.position.x, testZ)) {
                this.camera.position.z = testZ;
            }
        }

        this.camera.position.y = this.playerHeight;
    }

    // ==================== COLLISION ====================

    _collides(x, z) {
        const r = this.collisionRadius;
        const playerBox = new THREE.Box3(
            new THREE.Vector3(x - r, 0, z - r),
            new THREE.Vector3(x + r, this.playerHeight, z + r)
        );
        for (const box of this.room.colliders) {
            if (playerBox.intersectsBox(box)) return true;
        }
        return false;
    }

    // ==================== KEYBOARD ====================

    _onKeyDown(e) {
        switch (e.code) {
            case 'KeyW': case 'ArrowUp': this.move.forward = true; break;
            case 'KeyS': case 'ArrowDown': this.move.backward = true; break;
            case 'KeyA': case 'ArrowLeft': this.move.left = true; break;
            case 'KeyD': case 'ArrowRight': this.move.right = true; break;
        }
    }

    _onKeyUp(e) {
        switch (e.code) {
            case 'KeyW': case 'ArrowUp': this.move.forward = false; break;
            case 'KeyS': case 'ArrowDown': this.move.backward = false; break;
            case 'KeyA': case 'ArrowLeft': this.move.left = false; break;
            case 'KeyD': case 'ArrowRight': this.move.right = false; break;
        }
    }

    // ==================== PUBLIC API ====================

    lock() {
        if (this.isMobile) {
            this.locked = true;
            if (this.joystick) this.joystick.show();
        } else if (this.controls) {
            this.controls.lock();
        }
    }

    unlock() {
        if (this.isMobile) {
            this.locked = false;
            if (this.joystick) this.joystick.hide();
        } else if (this.controls) {
            this.controls.unlock();
        }
    }

    isLocked() { return this.locked; }
    isMobileMode() { return this.isMobile; }
}
