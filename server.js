const express = require('express');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 3600;

// --- Data paths ---
const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const ARTWORKS_FILE = path.join(DATA_DIR, 'artworks.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const PASSWORD_FILE = path.join(DATA_DIR, 'admin-password.json');

// Ensure dirs exist
[DATA_DIR, UPLOADS_DIR].forEach(d => { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); });

// --- JSON helpers ---
function readJSON(file, fallback) {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch { return fallback; }
}
function writeJSON(file, data) {
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

// --- In-memory auth tokens ---
const activeTokens = new Map();
const DEFAULT_PASSWORD = 'magatelier2026';

// Initialize admin password if empty
(function initPassword() {
    const pw = readJSON(PASSWORD_FILE, { hash: '' });
    if (!pw.hash) {
        pw.hash = bcrypt.hashSync(DEFAULT_PASSWORD, 10);
        writeJSON(PASSWORD_FILE, pw);
        console.log(`Admin password initialized (default: ${DEFAULT_PASSWORD})`);
    }
})();

// --- Middleware ---
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOADS_DIR));

// --- Multer upload config ---
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, uuidv4() + ext);
    }
});
const upload = multer({
    storage,
    limits: { fileSize: 50 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowed = /\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i;
        if (allowed.test(path.extname(file.originalname))) cb(null, true);
        else cb(new Error('Only image files allowed'));
    }
});

// --- Auth middleware ---
function requireAuth(req, res, next) {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });
    const token = auth.slice(7);
    if (!activeTokens.has(token)) return res.status(401).json({ error: 'Invalid token' });
    next();
}

// ==================== AUTH ROUTES ====================

app.post('/api/auth/login', (req, res) => {
    const { password } = req.body;
    const pw = readJSON(PASSWORD_FILE, { hash: '' });
    if (!bcrypt.compareSync(password || '', pw.hash)) {
        return res.status(401).json({ error: 'Invalid password' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    activeTokens.set(token, { createdAt: Date.now() });
    res.json({ token });
});

app.post('/api/auth/logout', (req, res) => {
    const auth = req.headers.authorization;
    if (auth && auth.startsWith('Bearer ')) activeTokens.delete(auth.slice(7));
    res.json({ ok: true });
});

app.get('/api/auth/check', (req, res) => {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) return res.json({ valid: false });
    res.json({ valid: activeTokens.has(auth.slice(7)) });
});

// ==================== ARTWORKS ROUTES ====================

// List all artworks (public)
app.get('/api/artworks', (req, res) => {
    const artworks = readJSON(ARTWORKS_FILE, []);
    artworks.sort((a, b) => (a.order || 0) - (b.order || 0));
    res.json(artworks);
});

// Get single artwork (public)
app.get('/api/artworks/:id', (req, res) => {
    const artworks = readJSON(ARTWORKS_FILE, []);
    const art = artworks.find(a => a.id === req.params.id);
    if (!art) return res.status(404).json({ error: 'Not found' });
    res.json(art);
});

// Create artwork (admin)
app.post('/api/artworks', requireAuth, upload.single('image'), (req, res) => {
    const artworks = readJSON(ARTWORKS_FILE, []);
    const data = req.body;
    const artwork = {
        id: uuidv4(),
        title: data.title || 'Untitled',
        artist: data.artist || 'Unknown',
        description: data.description || '',
        price: data.price || '',
        medium: data.medium || '',
        dimensions: data.dimensions || '',
        year: parseInt(data.year) || null,
        image: req.file ? req.file.filename : '',
        width: parseInt(data.width) || 0,
        height: parseInt(data.height) || 0,
        order: artworks.length,
        createdAt: new Date().toISOString()
    };
    artworks.push(artwork);
    writeJSON(ARTWORKS_FILE, artworks);
    res.status(201).json(artwork);
});

// Update artwork (admin)
app.put('/api/artworks/:id', requireAuth, upload.single('image'), (req, res) => {
    const artworks = readJSON(ARTWORKS_FILE, []);
    const idx = artworks.findIndex(a => a.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Not found' });

    const data = req.body;
    const art = artworks[idx];

    if (data.title !== undefined) art.title = data.title;
    if (data.artist !== undefined) art.artist = data.artist;
    if (data.description !== undefined) art.description = data.description;
    if (data.price !== undefined) art.price = data.price;
    if (data.medium !== undefined) art.medium = data.medium;
    if (data.dimensions !== undefined) art.dimensions = data.dimensions;
    if (data.year !== undefined) art.year = parseInt(data.year) || null;

    if (req.file) {
        // Delete old image
        if (art.image && !art.image.startsWith('sample-')) {
            const oldPath = path.join(UPLOADS_DIR, art.image);
            if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
        }
        art.image = req.file.filename;
    }

    artworks[idx] = art;
    writeJSON(ARTWORKS_FILE, artworks);
    res.json(art);
});

// Delete artwork (admin)
app.delete('/api/artworks/:id', requireAuth, (req, res) => {
    let artworks = readJSON(ARTWORKS_FILE, []);
    const art = artworks.find(a => a.id === req.params.id);
    if (!art) return res.status(404).json({ error: 'Not found' });

    // Delete image file
    if (art.image && !art.image.startsWith('sample-')) {
        const imgPath = path.join(UPLOADS_DIR, art.image);
        if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
    }

    artworks = artworks.filter(a => a.id !== req.params.id);
    // Re-order
    artworks.forEach((a, i) => a.order = i);
    writeJSON(ARTWORKS_FILE, artworks);
    res.json({ ok: true });
});

// Reorder artworks (admin)
app.put('/api/artworks-reorder', requireAuth, (req, res) => {
    const { ids } = req.body; // Array of artwork IDs in new order
    if (!Array.isArray(ids)) return res.status(400).json({ error: 'ids array required' });

    const artworks = readJSON(ARTWORKS_FILE, []);
    const reordered = [];
    ids.forEach((id, i) => {
        const art = artworks.find(a => a.id === id);
        if (art) { art.order = i; reordered.push(art); }
    });
    // Append any not in ids list
    artworks.forEach(a => {
        if (!ids.includes(a.id)) { a.order = reordered.length; reordered.push(a); }
    });
    writeJSON(ARTWORKS_FILE, reordered);
    res.json(reordered);
});

// ==================== CONTACT ROUTE ====================

const MESSAGES_FILE = path.join(DATA_DIR, 'messages.json');

app.post('/api/contact', (req, res) => {
    const { name, email, subject, message } = req.body;
    if (!name || !email || !message) {
        return res.status(400).json({ error: 'Name, email, and message are required' });
    }
    const messages = readJSON(MESSAGES_FILE, []);
    messages.push({
        id: uuidv4(),
        name, email, subject: subject || '',
        message,
        createdAt: new Date().toISOString(),
        read: false
    });
    writeJSON(MESSAGES_FILE, messages);
    res.json({ ok: true });
});

// ==================== ABOUT PAGE ROUTES ====================

const ABOUT_FILE = path.join(DATA_DIR, 'about.json');

app.get('/api/about', (req, res) => {
    res.json(readJSON(ABOUT_FILE, {
        artistName: 'Magdalena Wichrowska',
        subtitle: 'Founder & Artist, MAG Atelier',
        bio: '',
        portrait: ''
    }));
});

app.put('/api/about', requireAuth, upload.single('portrait'), (req, res) => {
    const about = readJSON(ABOUT_FILE, {});
    const data = req.body;

    if (data.artistName !== undefined) about.artistName = data.artistName;
    if (data.subtitle !== undefined) about.subtitle = data.subtitle;
    if (data.bio !== undefined) about.bio = data.bio;

    if (req.file) {
        // Delete old portrait
        if (about.portrait) {
            const oldPath = path.join(UPLOADS_DIR, about.portrait);
            if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
        }
        about.portrait = req.file.filename;
    }

    writeJSON(ABOUT_FILE, about);
    res.json(about);
});

// ==================== SETTINGS ROUTES ====================

app.get('/api/settings', (req, res) => {
    res.json(readJSON(SETTINGS_FILE, {}));
});

app.put('/api/settings', requireAuth, (req, res) => {
    const settings = readJSON(SETTINGS_FILE, {});
    Object.assign(settings, req.body);
    writeJSON(SETTINGS_FILE, settings);
    res.json(settings);
});

// ==================== START ====================

app.listen(PORT, () => {
    console.log(`\n  MagAtelier Gallery Server`);
    console.log(`  http://localhost:${PORT}\n`);
    console.log(`  Admin: http://localhost:${PORT}/admin.html`);
    console.log(`  Default password: ${DEFAULT_PASSWORD}\n`);
});
