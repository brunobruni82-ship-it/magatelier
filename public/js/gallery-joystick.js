// === MagAtelier Virtual Joystick ===
// Dual joystick for mobile: left = move, right = camera look
// Also provides a center-tap interact button

class VirtualJoystick {
    constructor() {
        this.isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

        // Output values (normalized -1 to 1)
        this.moveX = 0;  // left/right
        this.moveY = 0;  // forward/back
        this.lookX = 0;  // yaw
        this.lookY = 0;  // pitch

        // Joystick config
        this.baseRadius = 55;
        this.knobRadius = 25;
        this.deadZone = 0.12;

        // Touch tracking
        this.leftTouch = null;   // touch ID for left joystick
        this.rightTouch = null;  // touch ID for right joystick
        this.leftOrigin = { x: 0, y: 0 };
        this.rightOrigin = { x: 0, y: 0 };

        // DOM elements
        this.container = null;
        this.leftBase = null;
        this.leftKnob = null;
        this.rightBase = null;
        this.rightKnob = null;
        this.interactBtn = null;

        // Callbacks
        this.onInteract = null;

        this._onTouchStart = this._onTouchStart.bind(this);
        this._onTouchMove = this._onTouchMove.bind(this);
        this._onTouchEnd = this._onTouchEnd.bind(this);
    }

    init() {
        if (!this.isTouchDevice) return;

        this._createDOM();
        this._bindEvents();
    }

    _createDOM() {
        // Container
        this.container = document.createElement('div');
        this.container.id = 'joystick-container';
        document.body.appendChild(this.container);

        // Left joystick (movement)
        this.leftBase = this._createBase('joystick-left');
        this.leftKnob = this._createKnob(this.leftBase);
        this.container.appendChild(this.leftBase);

        // Right joystick (camera look)
        this.rightBase = this._createBase('joystick-right');
        this.rightKnob = this._createKnob(this.rightBase);
        this.container.appendChild(this.rightBase);

        // Interact button (center bottom)
        this.interactBtn = document.createElement('button');
        this.interactBtn.id = 'joystick-interact';
        this.interactBtn.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 8v8M8 12h8"/></svg>';
        this.interactBtn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (this.onInteract) this.onInteract();
        });
        this.container.appendChild(this.interactBtn);

        // Movement labels
        const leftLabel = document.createElement('div');
        leftLabel.className = 'joystick-label joystick-label-left';
        leftLabel.textContent = 'MOVE';
        this.container.appendChild(leftLabel);

        const rightLabel = document.createElement('div');
        rightLabel.className = 'joystick-label joystick-label-right';
        rightLabel.textContent = 'LOOK';
        this.container.appendChild(rightLabel);
    }

    _createBase(id) {
        const base = document.createElement('div');
        base.id = id;
        base.className = 'joystick-base';
        return base;
    }

    _createKnob(base) {
        const knob = document.createElement('div');
        knob.className = 'joystick-knob';
        base.appendChild(knob);
        return knob;
    }

    _bindEvents() {
        // Use the whole document for touch so joystick works even dragging outside base
        document.addEventListener('touchstart', this._onTouchStart, { passive: false });
        document.addEventListener('touchmove', this._onTouchMove, { passive: false });
        document.addEventListener('touchend', this._onTouchEnd, { passive: false });
        document.addEventListener('touchcancel', this._onTouchEnd, { passive: false });
    }

    _onTouchStart(e) {
        for (const touch of e.changedTouches) {
            const x = touch.clientX;
            const y = touch.clientY;
            const halfW = window.innerWidth / 2;

            // Skip if touching UI elements (info panel, blocker, interact btn)
            const el = document.elementFromPoint(x, y);
            if (el && (el.closest('#info-panel') || el.closest('#blocker') || el.closest('#loading-screen'))) continue;

            if (x < halfW && this.leftTouch === null) {
                // Left side = movement joystick
                e.preventDefault();
                this.leftTouch = touch.identifier;
                this.leftOrigin = { x, y };
                this._positionBase(this.leftBase, x, y);
                this.leftBase.classList.add('active');
            } else if (x >= halfW && this.rightTouch === null) {
                // Right side = look joystick
                e.preventDefault();
                this.rightTouch = touch.identifier;
                this.rightOrigin = { x, y };
                this._positionBase(this.rightBase, x, y);
                this.rightBase.classList.add('active');
            }
        }
    }

    _onTouchMove(e) {
        for (const touch of e.changedTouches) {
            if (touch.identifier === this.leftTouch) {
                e.preventDefault();
                const dx = touch.clientX - this.leftOrigin.x;
                const dy = touch.clientY - this.leftOrigin.y;
                const { nx, ny } = this._clampAndNormalize(dx, dy);
                this.moveX = Math.abs(nx) > this.deadZone ? nx : 0;
                this.moveY = Math.abs(ny) > this.deadZone ? ny : 0;
                this._updateKnob(this.leftKnob, dx, dy);
            }
            if (touch.identifier === this.rightTouch) {
                e.preventDefault();
                const dx = touch.clientX - this.rightOrigin.x;
                const dy = touch.clientY - this.rightOrigin.y;
                const { nx, ny } = this._clampAndNormalize(dx, dy);
                this.lookX = Math.abs(nx) > this.deadZone ? nx : 0;
                this.lookY = Math.abs(ny) > this.deadZone ? ny : 0;
                this._updateKnob(this.rightKnob, dx, dy);
            }
        }
    }

    _onTouchEnd(e) {
        for (const touch of e.changedTouches) {
            if (touch.identifier === this.leftTouch) {
                this.leftTouch = null;
                this.moveX = 0;
                this.moveY = 0;
                this._resetKnob(this.leftKnob);
                this.leftBase.classList.remove('active');
            }
            if (touch.identifier === this.rightTouch) {
                this.rightTouch = null;
                this.lookX = 0;
                this.lookY = 0;
                this._resetKnob(this.rightKnob);
                this.rightBase.classList.remove('active');
            }
        }
    }

    _clampAndNormalize(dx, dy) {
        const dist = Math.sqrt(dx * dx + dy * dy);
        const maxDist = this.baseRadius;
        const clamped = Math.min(dist, maxDist);
        if (dist === 0) return { nx: 0, ny: 0 };
        const nx = (dx / dist) * (clamped / maxDist);
        const ny = (dy / dist) * (clamped / maxDist);
        return { nx, ny };
    }

    _positionBase(base, x, y) {
        base.style.left = (x - this.baseRadius) + 'px';
        base.style.top = (y - this.baseRadius) + 'px';
    }

    _updateKnob(knob, dx, dy) {
        const dist = Math.sqrt(dx * dx + dy * dy);
        const maxDist = this.baseRadius - this.knobRadius;
        const clamped = Math.min(dist, maxDist);
        if (dist === 0) {
            knob.style.transform = 'translate(-50%, -50%)';
            return;
        }
        const cx = (dx / dist) * clamped;
        const cy = (dy / dist) * clamped;
        knob.style.transform = `translate(calc(-50% + ${cx}px), calc(-50% + ${cy}px))`;
    }

    _resetKnob(knob) {
        knob.style.transform = 'translate(-50%, -50%)';
    }

    show() {
        if (this.container) this.container.style.display = 'block';
    }

    hide() {
        if (this.container) this.container.style.display = 'none';
    }

    isActive() {
        return this.leftTouch !== null || this.rightTouch !== null;
    }
}
