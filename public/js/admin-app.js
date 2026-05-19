// === MagAtelier Admin Panel ===

(function () {
    const API = '';
    let token = localStorage.getItem('magatelier-admin-token') || '';

    // --- DOM refs ---
    const loginView = document.getElementById('login-view');
    const dashView = document.getElementById('dashboard-view');
    const loginForm = document.getElementById('login-form');
    const loginError = document.getElementById('login-error');
    const loginPw = document.getElementById('login-password');
    const artworksGrid = document.getElementById('artworks-grid');
    const modal = document.getElementById('artwork-modal');
    const artForm = document.getElementById('artwork-form');
    const modalTitle = document.getElementById('modal-title');
    const dropZone = document.getElementById('drop-zone');
    const artPreview = document.getElementById('art-preview');
    const artFile = document.getElementById('art-file');

    // Settings
    const setName = document.getElementById('set-name');
    const setWallColor = document.getElementById('set-wall-color');
    const setSpotlight = document.getElementById('set-spotlight');
    const setAmbient = document.getElementById('set-ambient');
    const setRoomLength = document.getElementById('set-room-length');
    const setRoomWidth = document.getElementById('set-room-width');

    // --- Auth helpers ---
    function headers() { return { 'Authorization': 'Bearer ' + token }; }

    async function checkAuth() {
        if (!token) return showLogin();
        try {
            const res = await fetch(API + 'api/auth/check', { headers: headers() });
            const data = await res.json();
            if (data.valid) showDashboard();
            else showLogin();
        } catch { showLogin(); }
    }

    function showLogin() {
        loginView.style.display = 'block';
        dashView.style.display = 'none';
        loginPw.focus();
    }

    function showDashboard() {
        loginView.style.display = 'none';
        dashView.style.display = 'block';
        loadArtworks();
        loadAbout();
        loadSettings();
    }

    // --- Login ---
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        loginError.textContent = '';
        try {
            const res = await fetch(API + 'api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password: loginPw.value })
            });
            if (res.ok) {
                const data = await res.json();
                token = data.token;
                localStorage.setItem('magatelier-admin-token', token);
                showDashboard();
            } else {
                loginError.textContent = 'Invalid password';
            }
        } catch (err) {
            loginError.textContent = 'Connection error';
        }
    });

    // Logout
    document.getElementById('btn-logout').addEventListener('click', () => {
        fetch(API + 'api/auth/logout', { method: 'POST', headers: headers() });
        token = '';
        localStorage.removeItem('magatelier-admin-token');
        showLogin();
    });

    // --- Artworks CRUD ---
    let artworks = [];

    async function loadArtworks() {
        try {
            const res = await fetch(API + 'api/artworks');
            artworks = await res.json();
            renderArtworks();
        } catch (err) {
            artworksGrid.innerHTML = '<p style="color:var(--danger)">Failed to load artworks</p>';
        }
    }

    function renderArtworks() {
        artworksGrid.innerHTML = '';
        if (artworks.length === 0) {
            artworksGrid.innerHTML = '<p style="color:var(--text-muted);padding:2rem;">No artworks yet. Click "+ Add Artwork" to get started.</p>';
            return;
        }
        artworks.forEach((art, idx) => {
            const card = document.createElement('div');
            card.className = 'artwork-admin-card';
            card.draggable = true;
            card.dataset.id = art.id;
            card.dataset.idx = idx;

            const imgSrc = art.image && !art.image.startsWith('sample-')
                ? 'uploads/' + art.image
                : 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="180"><rect fill="#1e1e30" width="300" height="180"/><text x="150" y="95" fill="#555" font-size="14" text-anchor="middle">${art.title || 'No image'}</text></svg>`);

            card.innerHTML = `
                <img class="artwork-admin-thumb" src="${imgSrc}" alt="${art.title}" onerror="this.style.background='var(--primary-light)'">
                <div class="artwork-admin-info">
                    <h3>${art.title || 'Untitled'}</h3>
                    <div class="artist">${art.artist || 'Unknown'}</div>
                    <div class="price">${art.price || ''}</div>
                </div>
                <div class="artwork-admin-actions">
                    <button class="btn btn-outline btn-edit" data-id="${art.id}">Edit</button>
                    <button class="btn btn-danger btn-delete" data-id="${art.id}">Delete</button>
                </div>
            `;

            // Drag events
            card.addEventListener('dragstart', (e) => {
                card.classList.add('dragging');
                e.dataTransfer.setData('text/plain', art.id);
            });
            card.addEventListener('dragend', () => card.classList.remove('dragging'));
            card.addEventListener('dragover', (e) => { e.preventDefault(); card.classList.add('drag-over'); });
            card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
            card.addEventListener('drop', (e) => {
                e.preventDefault();
                card.classList.remove('drag-over');
                const draggedId = e.dataTransfer.getData('text/plain');
                reorderArtworks(draggedId, art.id);
            });

            artworksGrid.appendChild(card);
        });

        // Edit buttons
        artworksGrid.querySelectorAll('.btn-edit').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                openEditModal(btn.dataset.id);
            });
        });

        // Delete buttons
        artworksGrid.querySelectorAll('.btn-delete').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                if (!confirm('Delete this artwork?')) return;
                await fetch(API + 'api/artworks/' + btn.dataset.id, {
                    method: 'DELETE', headers: headers()
                });
                loadArtworks();
            });
        });
    }

    async function reorderArtworks(draggedId, targetId) {
        const ids = artworks.map(a => a.id);
        const fromIdx = ids.indexOf(draggedId);
        const toIdx = ids.indexOf(targetId);
        if (fromIdx === -1 || toIdx === -1) return;

        ids.splice(fromIdx, 1);
        ids.splice(toIdx, 0, draggedId);

        await fetch(API + 'api/artworks-reorder', {
            method: 'PUT',
            headers: { ...headers(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids })
        });
        loadArtworks();
    }

    // --- Modal ---
    let editingId = null;
    let selectedFile = null;

    document.getElementById('btn-add-artwork').addEventListener('click', () => openAddModal());
    document.getElementById('modal-cancel').addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

    function openAddModal() {
        editingId = null;
        modalTitle.textContent = 'Add Artwork';
        artForm.reset();
        artPreview.style.display = 'none';
        selectedFile = null;
        modal.classList.remove('hidden');
    }

    function openEditModal(id) {
        const art = artworks.find(a => a.id === id);
        if (!art) return;
        editingId = id;
        modalTitle.textContent = 'Edit Artwork';

        document.getElementById('art-title').value = art.title || '';
        document.getElementById('art-artist').value = art.artist || '';
        document.getElementById('art-description').value = art.description || '';
        document.getElementById('art-price').value = art.price || '';
        document.getElementById('art-year').value = art.year || '';
        document.getElementById('art-medium').value = art.medium || '';
        document.getElementById('art-dimensions').value = art.dimensions || '';

        if (art.image && !art.image.startsWith('sample-')) {
            artPreview.src = 'uploads/' + art.image;
            artPreview.style.display = 'block';
        } else {
            artPreview.style.display = 'none';
        }

        selectedFile = null;
        modal.classList.remove('hidden');
    }

    function closeModal() {
        modal.classList.add('hidden');
        editingId = null;
        selectedFile = null;
    }

    // File drop/select
    artFile.addEventListener('change', (e) => {
        if (e.target.files[0]) previewFile(e.target.files[0]);
    });
    dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('drag-active'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-active'));
    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('drag-active');
        if (e.dataTransfer.files[0]) previewFile(e.dataTransfer.files[0]);
    });

    function previewFile(file) {
        selectedFile = file;
        const reader = new FileReader();
        reader.onload = (e) => {
            artPreview.src = e.target.result;
            artPreview.style.display = 'block';
        };
        reader.readAsDataURL(file);
    }

    // Form submit
    artForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const formData = new FormData();
        formData.append('title', document.getElementById('art-title').value);
        formData.append('artist', document.getElementById('art-artist').value);
        formData.append('description', document.getElementById('art-description').value);
        formData.append('price', document.getElementById('art-price').value);
        formData.append('year', document.getElementById('art-year').value);
        formData.append('medium', document.getElementById('art-medium').value);
        formData.append('dimensions', document.getElementById('art-dimensions').value);

        if (selectedFile) formData.append('image', selectedFile);

        const url = editingId
            ? API + 'api/artworks/' + editingId
            : API + 'api/artworks';
        const method = editingId ? 'PUT' : 'POST';

        try {
            const res = await fetch(url, {
                method,
                headers: { 'Authorization': 'Bearer ' + token },
                body: formData
            });
            if (res.ok) {
                closeModal();
                loadArtworks();
            } else {
                alert('Save failed: ' + (await res.text()));
            }
        } catch (err) {
            alert('Error saving artwork');
        }
    });

    // --- Settings ---
    async function loadSettings() {
        try {
            const res = await fetch(API + 'api/settings');
            const s = await res.json();
            setName.value = s.galleryName || 'MagAtelier';
            setWallColor.value = s.wallColor || '#f5f0eb';
            setSpotlight.value = s.spotlightIntensity || 1.5;
            setAmbient.value = s.ambientIntensity || 0.3;
            setRoomLength.value = s.roomLength || 30;
            setRoomWidth.value = s.roomWidth || 12;
        } catch {}
    }

    document.getElementById('btn-save-settings').addEventListener('click', async () => {
        const settings = {
            galleryName: setName.value,
            wallColor: setWallColor.value,
            spotlightIntensity: parseFloat(setSpotlight.value),
            ambientIntensity: parseFloat(setAmbient.value),
            roomLength: parseInt(setRoomLength.value),
            roomWidth: parseInt(setRoomWidth.value)
        };
        try {
            await fetch(API + 'api/settings', {
                method: 'PUT',
                headers: { ...headers(), 'Content-Type': 'application/json' },
                body: JSON.stringify(settings)
            });
            alert('Settings saved!');
        } catch { alert('Failed to save settings'); }
    });

    // --- About Page ---
    const aboutName = document.getElementById('about-name');
    const aboutSubtitle = document.getElementById('about-subtitle');
    const aboutBio = document.getElementById('about-bio');
    const portraitPreview = document.getElementById('portrait-preview');
    const portraitFile = document.getElementById('portrait-file');
    const portraitDropZone = document.getElementById('portrait-drop-zone');
    let selectedPortrait = null;

    async function loadAbout() {
        try {
            const res = await fetch(API + 'api/about');
            const about = await res.json();
            aboutName.value = about.artistName || '';
            aboutSubtitle.value = about.subtitle || '';
            aboutBio.value = about.bio || '';
            if (about.portrait) {
                portraitPreview.src = 'uploads/' + about.portrait;
                portraitPreview.style.display = 'block';
            }
        } catch {}
    }

    portraitFile.addEventListener('change', (e) => {
        if (e.target.files[0]) previewPortrait(e.target.files[0]);
    });
    portraitDropZone.addEventListener('dragover', (e) => { e.preventDefault(); portraitDropZone.classList.add('drag-active'); });
    portraitDropZone.addEventListener('dragleave', () => portraitDropZone.classList.remove('drag-active'));
    portraitDropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        portraitDropZone.classList.remove('drag-active');
        if (e.dataTransfer.files[0]) previewPortrait(e.dataTransfer.files[0]);
    });

    function previewPortrait(file) {
        selectedPortrait = file;
        const reader = new FileReader();
        reader.onload = (e) => {
            portraitPreview.src = e.target.result;
            portraitPreview.style.display = 'block';
        };
        reader.readAsDataURL(file);
    }

    document.getElementById('btn-save-about').addEventListener('click', async () => {
        const formData = new FormData();
        formData.append('artistName', aboutName.value);
        formData.append('subtitle', aboutSubtitle.value);
        formData.append('bio', aboutBio.value);
        if (selectedPortrait) formData.append('portrait', selectedPortrait);

        try {
            const res = await fetch(API + 'api/about', {
                method: 'PUT',
                headers: { 'Authorization': 'Bearer ' + token },
                body: formData
            });
            if (res.ok) {
                selectedPortrait = null;
                alert('About page saved!');
            } else {
                alert('Failed to save about page');
            }
        } catch { alert('Error saving about page'); }
    });

    // --- Init ---
    checkAuth();
})();
