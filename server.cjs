const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();

const distDir = path.join(__dirname, 'dist');
if (!fs.existsSync(distDir)) {
    console.error('❌ dist/ not found — run "npm run build" first');
    process.exit(1);
}

// Hashed build output: a file name never changes content.
app.use('/assets', express.static(path.join(distDir, 'assets'), {
    immutable: true,
    maxAge: '1y',
}));

// Serve other static files (icons, fonts, manifest, etc.)
// sw.js must always be revalidated, or browsers/CDN keep the old one and miss deploys.
app.use(express.static(distDir, {
    index: false,
    setHeaders: (res, filePath) => {
        if (/(^|[\\/])(sw|workbox-[^/\\]*)\.js$/.test(filePath)) res.setHeader('Cache-Control', 'no-cache');
    }
}));

// Health check
app.get('/health', (req, res) => res.status(200).send('OK'));

// SPA catch-all — return index.html for every non-asset route
app.get('*', (req, res) => {
    if (req.url.match(/\.(js|css|png|jpg|jpeg|gif|svg|ico|woff|woff2|ttf|eot|map|json)$/)) {
        console.log(`❌ Static asset not found: ${req.url}`);
        return res.status(404).send('Not found');
    }
    // index.html names the hashed chunks of the current build; a cached copy points at deleted files.
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distDir, 'index.html'));
});

const port = process.env.PORT || 5174;
app.listen(port, () => {
    console.log(`Mixdeck server listening on port ${port}`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});
