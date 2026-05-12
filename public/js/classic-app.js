// === MagAtelier Traditional Desktop Gallery ===
// Masonry layout + lightbox viewer

(function () {
    let artworks = [];
    let currentIdx = 0;

    const masonryGrid = document.getElementById('masonry-grid');
    const artworkCount = document.getElementById('artwork-count');
    const lightbox = document.getElementById('lightbox');
    const lbImg = document.getElementById('lightbox-img');
    const lbTitle = document.getElementById('lightbox-title');
    const lbArtist = document.getElementById('lightbox-artist');
    const lbMeta = document.getElementById('lightbox-meta');
    const lbDesc = document.getElementById('lightbox-desc');
    const lbPrice = document.getElementById('lightbox-price');

    // --- Load artworks ---
    async function loadArtworks() {
        try {
            const res = await fetch('api/artworks');
            artworks = await res.json();
            artworkCount.textContent = artworks.length + ' artwork' + (artworks.length !== 1 ? 's' : '');
            renderMasonry();
        } catch (err) {
            masonryGrid.innerHTML = '<p style="color:var(--text-muted);padding:3rem;text-align:center;">Unable to load artworks</p>';
        }
    }

    function getImageSrc(art) {
        if (art.image && !art.image.startsWith('sample-')) {
            return 'uploads/' + art.image;
        }
        // Generate placeholder
        const colors = [
            ['#0a1628', '#1a3a5c', '#8ab4f8'],
            ['#c8a050', '#607030', '#806020'],
            ['#1a1a2e', '#4a4a6e', '#f0e8d0'],
            ['#1a3050', '#3070a0', '#f0f0f0'],
            ['#2a5040', '#5a9070', '#d0e8d0'],
            ['#4080a0', '#f0d8c0', '#80c0d0']
        ];
        const palette = colors[artworks.indexOf(art) % colors.length];
        // Vary heights for masonry effect
        const heights = [300, 380, 260, 340, 420, 290];
        const h = heights[artworks.indexOf(art) % heights.length];

        return 'data:image/svg+xml,' + encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="${h}">
                <defs>
                    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stop-color="${palette[0]}"/>
                        <stop offset="50%" stop-color="${palette[1]}"/>
                        <stop offset="100%" stop-color="${palette[2]}"/>
                    </linearGradient>
                </defs>
                <rect fill="url(#g)" width="600" height="${h}"/>
                <text x="300" y="${h/2 - 10}" fill="#fff" font-size="22" text-anchor="middle" font-family="Georgia,serif">${art.title || 'Artwork'}</text>
                <text x="300" y="${h/2 + 18}" fill="#ccc" font-size="14" text-anchor="middle" font-family="sans-serif">${art.artist || ''}</text>
            </svg>`
        );
    }

    function renderMasonry() {
        masonryGrid.innerHTML = '';

        if (artworks.length === 0) {
            masonryGrid.innerHTML = '<p style="color:var(--text-muted);padding:3rem;text-align:center;">No artworks in the gallery yet</p>';
            return;
        }

        artworks.forEach((art, idx) => {
            const item = document.createElement('div');
            item.className = 'masonry-item';

            item.innerHTML = `
                <img class="masonry-img" src="${getImageSrc(art)}" alt="${art.title}" loading="lazy">
                <div class="masonry-overlay">
                    <div class="masonry-title">${art.title || 'Untitled'}</div>
                    <div class="masonry-artist">${art.artist || 'Unknown'}</div>
                    ${art.price ? `<div class="masonry-price">${art.price}</div>` : ''}
                </div>
            `;

            item.addEventListener('click', () => openLightbox(idx));
            masonryGrid.appendChild(item);
        });
    }

    // --- Lightbox ---
    function openLightbox(idx) {
        currentIdx = idx;
        showLightbox();
        lightbox.classList.add('open');
        document.body.style.overflow = 'hidden';
    }

    function closeLightbox() {
        lightbox.classList.remove('open');
        document.body.style.overflow = '';
    }

    function showLightbox() {
        const art = artworks[currentIdx];
        if (!art) return;

        lbImg.src = getImageSrc(art);
        lbTitle.textContent = art.title || 'Untitled';
        lbArtist.textContent = art.artist || 'Unknown Artist';
        lbMeta.textContent = [art.year, art.medium].filter(Boolean).join(' | ');
        lbDesc.textContent = art.description || '';
        lbPrice.textContent = art.price || '';
        lbPrice.style.display = art.price ? 'block' : 'none';
    }

    // Close
    document.getElementById('lightbox-close').addEventListener('click', closeLightbox);
    lightbox.addEventListener('click', (e) => {
        if (e.target === lightbox || e.target.classList.contains('lightbox-left')) closeLightbox();
    });

    // Nav
    document.getElementById('lightbox-prev').addEventListener('click', () => {
        currentIdx = (currentIdx - 1 + artworks.length) % artworks.length;
        showLightbox();
    });
    document.getElementById('lightbox-next').addEventListener('click', () => {
        currentIdx = (currentIdx + 1) % artworks.length;
        showLightbox();
    });

    // Keyboard
    document.addEventListener('keydown', (e) => {
        if (!lightbox.classList.contains('open')) return;
        if (e.code === 'Escape') closeLightbox();
        if (e.code === 'ArrowLeft') {
            currentIdx = (currentIdx - 1 + artworks.length) % artworks.length;
            showLightbox();
        }
        if (e.code === 'ArrowRight') {
            currentIdx = (currentIdx + 1) % artworks.length;
            showLightbox();
        }
    });

    // --- Init ---
    loadArtworks();
})();
