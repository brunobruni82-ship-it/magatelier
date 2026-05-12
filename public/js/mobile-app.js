// === MagAtelier Mobile Gallery ===

(function () {
    let artworks = [];
    let currentIdx = 0;

    const artworkGrid = document.getElementById('artwork-grid');
    const expandedView = document.getElementById('artwork-expanded');
    const expandedImage = document.getElementById('expanded-image');
    const expandedTitle = document.getElementById('expanded-title');
    const expandedArtist = document.getElementById('expanded-artist');
    const expandedMeta = document.getElementById('expanded-meta');
    const expandedDesc = document.getElementById('expanded-desc');
    const expandedPrice = document.getElementById('expanded-price');

    // --- Navigation ---
    const navOpen = document.getElementById('nav-open');
    const navClose = document.getElementById('nav-close');
    const mobileNav = document.getElementById('mobile-nav');

    navOpen.addEventListener('click', () => mobileNav.classList.add('open'));
    navClose.addEventListener('click', () => mobileNav.classList.remove('open'));
    mobileNav.querySelectorAll('a').forEach(a => {
        a.addEventListener('click', () => mobileNav.classList.remove('open'));
    });

    // --- Load artworks ---
    async function loadArtworks() {
        try {
            const res = await fetch('api/artworks');
            artworks = await res.json();
            renderGrid();
        } catch (err) {
            artworkGrid.innerHTML = '<p style="color:var(--text-muted);padding:2rem;text-align:center;">Unable to load artworks</p>';
        }
    }

    function getImageSrc(art) {
        if (art.image && !art.image.startsWith('sample-')) {
            return 'uploads/' + art.image;
        }
        // Generate placeholder SVG
        const colors = ['#1a3a5c', '#5a3a2c', '#2c5a3a', '#5a2c4a', '#3a2c5a', '#5a4a2c'];
        const color = colors[artworks.indexOf(art) % colors.length];
        return 'data:image/svg+xml,' + encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300">
                <rect fill="${color}" width="400" height="300"/>
                <text x="200" y="145" fill="#fff" font-size="16" text-anchor="middle" font-family="Georgia,serif">${art.title || 'Artwork'}</text>
                <text x="200" y="170" fill="#ccc" font-size="12" text-anchor="middle" font-family="sans-serif">${art.artist || ''}</text>
            </svg>`
        );
    }

    function renderGrid() {
        artworkGrid.innerHTML = '';

        if (artworks.length === 0) {
            artworkGrid.innerHTML = '<p style="color:var(--text-muted);padding:2rem;text-align:center;">No artworks in the gallery yet</p>';
            return;
        }

        artworks.forEach((art, idx) => {
            const card = document.createElement('div');
            card.className = 'artwork-card';
            card.innerHTML = `
                <img class="artwork-card-img" src="${getImageSrc(art)}" alt="${art.title}" loading="lazy">
                <div class="artwork-card-body">
                    <div class="artwork-card-title">${art.title || 'Untitled'}</div>
                    <div class="artwork-card-artist">${art.artist || 'Unknown'}</div>
                    <div class="artwork-card-meta">${[art.year, art.medium].filter(Boolean).join(' | ')}</div>
                    ${art.price ? `<div class="artwork-card-price">${art.price}</div>` : ''}
                </div>
            `;
            card.addEventListener('click', () => openExpanded(idx));
            artworkGrid.appendChild(card);
        });
    }

    // --- Expanded view ---
    function openExpanded(idx) {
        currentIdx = idx;
        showExpanded();
        expandedView.classList.add('open');
        document.body.style.overflow = 'hidden';
    }

    function closeExpanded() {
        expandedView.classList.remove('open');
        document.body.style.overflow = '';
    }

    function showExpanded() {
        const art = artworks[currentIdx];
        if (!art) return;

        expandedImage.src = getImageSrc(art);
        expandedTitle.textContent = art.title || 'Untitled';
        expandedArtist.textContent = art.artist || 'Unknown Artist';
        expandedMeta.textContent = [art.year, art.medium].filter(Boolean).join(' | ');
        expandedDesc.textContent = art.description || '';
        expandedPrice.textContent = art.price || '';
        expandedPrice.style.display = art.price ? 'block' : 'none';

        // Scroll to top of expanded view
        expandedView.scrollTop = 0;
    }

    document.getElementById('expanded-close-btn').addEventListener('click', closeExpanded);

    document.getElementById('expanded-prev').addEventListener('click', () => {
        currentIdx = (currentIdx - 1 + artworks.length) % artworks.length;
        showExpanded();
    });

    document.getElementById('expanded-next').addEventListener('click', () => {
        currentIdx = (currentIdx + 1) % artworks.length;
        showExpanded();
    });

    // Swipe support
    let touchStartX = 0;
    expandedView.addEventListener('touchstart', (e) => {
        touchStartX = e.changedTouches[0].screenX;
    }, { passive: true });

    expandedView.addEventListener('touchend', (e) => {
        const diff = e.changedTouches[0].screenX - touchStartX;
        if (Math.abs(diff) > 60) {
            if (diff > 0) {
                currentIdx = (currentIdx - 1 + artworks.length) % artworks.length;
            } else {
                currentIdx = (currentIdx + 1) % artworks.length;
            }
            showExpanded();
        }
    }, { passive: true });

    // ESC to close
    document.addEventListener('keydown', (e) => {
        if (e.code === 'Escape') closeExpanded();
    });

    // --- Init ---
    loadArtworks();
})();
