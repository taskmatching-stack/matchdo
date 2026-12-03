'use strict';

/**
 * 列表用即時縮圖：允許媒體 CDN／Supabase Storage 原圖 → sharp 縮小後長快取回應。
 */

const sharp = require('sharp');

function allowedImageOrigins() {
    const out = [];
    const supabase = String(process.env.SUPABASE_URL || '').replace(/\/$/, '');
    if (supabase) out.push(supabase);
    const gcs = String(process.env.GCS_PUBLIC_BASE_URL || 'https://media.matchdo.cc').replace(/\/$/, '');
    if (gcs) out.push(gcs);
    return out;
}

function isAllowedPublicImageUrl(rawUrl) {
    const u = String(rawUrl || '').trim();
    if (!/^https:\/\//i.test(u)) return false;
    const origins = allowedImageOrigins();
    for (let i = 0; i < origins.length; i++) {
        const o = origins[i];
        if (u === o || u.indexOf(o + '/') === 0) return true;
    }
    return false;
}

function clampThumbWidth(raw) {
    const n = parseInt(raw, 10);
    if (!Number.isFinite(n)) return 240;
    return Math.min(480, Math.max(64, n));
}

/**
 * Express handler: GET /api/img-thumb?url=&w=
 */
function createImgThumbHandler() {
    return function imgThumbHandler(req, res) {
        const raw = req.query.url;
        if (!raw || typeof raw !== 'string') return res.status(400).send('Missing url');
        let decoded;
        try {
            decoded = decodeURIComponent(raw);
        } catch (_) {
            return res.status(400).send('Invalid url');
        }
        if (!isAllowedPublicImageUrl(decoded)) {
            return res.status(400).send('URL not allowed');
        }
        const width = clampThumbWidth(req.query.w);
        (async () => {
            try {
                const resp = await fetch(decoded, { method: 'GET', redirect: 'follow' });
                if (!resp.ok) {
                    res.status(resp.status === 404 ? 404 : 502).send(resp.statusText || 'Upstream error');
                    return;
                }
                const buf = Buffer.from(await resp.arrayBuffer());
                const out = await sharp(buf, { failOn: 'none' })
                    .rotate()
                    .resize(width, width, { fit: 'inside', withoutEnlargement: true })
                    .jpeg({ quality: 72, mozjpeg: true })
                    .toBuffer();
                res.setHeader('Content-Type', 'image/jpeg');
                res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
                res.setHeader('Vary', 'Accept');
                res.end(out);
            } catch (e) {
                console.error('img-thumb error:', e && e.message);
                if (!res.headersSent) res.status(502).send('Thumb error');
            }
        })();
    };
}

module.exports = {
    allowedImageOrigins,
    isAllowedPublicImageUrl,
    clampThumbWidth,
    createImgThumbHandler
};
