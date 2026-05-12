// === MagAtelier Main Gallery Orchestrator ===
// Initializes Three.js scene, renderer, post-processing, and wires all modules

(async function () {
    const loadingScreen = document.getElementById('loading-screen');
    const loadingText = document.getElementById('loading-text');

    function setLoadingMsg(msg) { loadingText.textContent = msg; }

    try {
        // --- Fetch settings ---
        setLoadingMsg('Loading gallery settings...');
        let settings;
        try {
            const res = await fetch('api/settings');
            settings = await res.json();
        } catch {
            settings = { roomWidth: 12, roomLength: 30, roomHeight: 5, galleryName: 'MagAtelier' };
        }

        // --- Gallery name ---
        document.getElementById('gallery-name').textContent = settings.galleryName || 'MagAtelier';

        // --- Scene ---
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x0a0a12);
        scene.fog = new THREE.FogExp2(0x0a0a12, 0.012);

        // --- Camera ---
        const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 100);
        camera.position.set(0, 1.7, settings.roomLength / 2 - 2);

        // --- Renderer ---
        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.0;
        renderer.outputEncoding = THREE.sRGBEncoding;
        renderer.physicallyCorrectLights = true;
        document.body.appendChild(renderer.domElement);

        // --- Lighting ---
        setLoadingMsg('Setting up lighting...');

        // Hemisphere light (sky/ground ambient)
        const hemiLight = new THREE.HemisphereLight(0xfff5e6, 0x8c7b6b, 0.25);
        scene.add(hemiLight);

        // Subtle directional fill
        const fillLight = new THREE.DirectionalLight(0xffeedd, 0.15);
        fillLight.position.set(0, settings.roomHeight - 0.5, 0);
        scene.add(fillLight);

        // --- Build Room ---
        setLoadingMsg('Building gallery room...');
        const room = new GalleryRoom(scene, settings);
        room.build();

        // --- Load Artworks ---
        setLoadingMsg('Loading artworks...');
        const artworks = new GalleryArtworks(scene, room);
        await artworks.loadArtworks();

        // --- Controls ---
        setLoadingMsg('Initializing controls...');
        const controls = new GalleryControls(camera, document.body, room);
        controls.init();

        // --- UI ---
        const ui = new GalleryUI(camera, controls);
        ui.init(artworks.artworkMeshes);

        // --- VR ---
        const vr = new GalleryVR(renderer, scene, camera);
        vr.init();

        // --- Post-processing ---
        let useSSAO = true;
        let composer = null;

        function setupComposer() {
            composer = new THREE.EffectComposer(renderer);
            const renderPass = new THREE.RenderPass(scene, camera);
            composer.addPass(renderPass);

            if (useSSAO && THREE.SSAOPass) {
                try {
                    const ssaoPass = new THREE.SSAOPass(scene, camera, window.innerWidth, window.innerHeight);
                    ssaoPass.kernelRadius = 0.6;
                    ssaoPass.minDistance = 0.001;
                    ssaoPass.maxDistance = 0.08;
                    composer.addPass(ssaoPass);
                } catch (e) {
                    console.warn('SSAO not available, using basic rendering');
                    useSSAO = false;
                }
            }
        }
        setupComposer();

        // Quality toggle
        const qualityBtn = document.getElementById('quality-toggle');
        qualityBtn.textContent = useSSAO ? 'HD' : 'SD';
        qualityBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            useSSAO = !useSSAO;
            qualityBtn.textContent = useSSAO ? 'HD' : 'SD';
            setupComposer();
        });

        // --- Hide loading screen ---
        loadingScreen.classList.add('fade-out');
        setTimeout(() => loadingScreen.remove(), 700);

        // --- Performance monitoring ---
        let frameCount = 0;
        let fpsAccum = 0;
        const autoDowngrade = () => {
            if (frameCount >= 120) {
                const avgFPS = fpsAccum / frameCount;
                if (avgFPS < 25 && useSSAO) {
                    useSSAO = false;
                    qualityBtn.textContent = 'SD';
                    setupComposer();
                    console.log('Auto-downgraded quality (avg FPS:', avgFPS.toFixed(1), ')');
                }
            }
        };

        // --- Animation loop ---
        const clock = new THREE.Clock();

        renderer.setAnimationLoop(function () {
            const delta = Math.min(clock.getDelta(), 0.1); // Cap delta

            controls.update(delta);
            ui.update();

            if (composer) {
                composer.render();
            } else {
                renderer.render(scene, camera);
            }

            // FPS tracking for auto-downgrade
            if (frameCount < 120) {
                fpsAccum += 1 / (delta || 0.016);
                frameCount++;
                if (frameCount === 120) autoDowngrade();
            }
        });

        // --- Resize ---
        window.addEventListener('resize', () => {
            const w = window.innerWidth;
            const h = window.innerHeight;
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h);
            if (composer) composer.setSize(w, h);
        });

    } catch (err) {
        console.error('Gallery initialization failed:', err);
        setLoadingMsg('Failed to load gallery. Please refresh.');
    }
})();
