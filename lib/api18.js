'use strict';

/**
 * Api18.dev 圖片編輯（hera-1.0-image-edit）：審核友善模式的「放人物／光影融合」。
 * 官方文件：https://api18.dev/docs/models/hera-1.0-image-edit/llms.txt
 *
 * - 只收公開圖片網址（1～3 張，JPEG/PNG/WEBP/BMP，單張 ≤10MB），不收 base64。
 *   因此先把 buffer 傳到 GCS 以不可猜 UUID 路徑暫存，呼叫結束（成功或失敗）立刻刪除。
 * - POST /v1/generate?wait=true 一次呼叫回傳成品，輸出網址為暫存，取回後立即下載。
 * - 沒有尺寸／比例參數，輸出尺寸由呼叫端另行處理。
 * - prompt 上限 2500 字元。
 */

const crypto = require('crypto');
const objectStorage = require('./object-storage');

const API18_BASE = 'https://api18.dev';
const API18_IMAGE_EDIT_MODEL_DEFAULT = 'hera-1.0-image-edit';
const API18_PROMPT_MAX = 2500;
const API18_TIMEOUT_MS = 180000;
const API18_TMP_BUCKET = 'api18-tmp';

function isPlausibleApi18ModelId(id) {
    return /^[a-z0-9][a-z0-9.-]*$/i.test(String(id || '').trim());
}

function normalizeApi18ModelId(raw, fallback) {
    const id = String(raw || '').trim();
    if (isPlausibleApi18ModelId(id)) return id;
    const fb = String(fallback || API18_IMAGE_EDIT_MODEL_DEFAULT).trim();
    return isPlausibleApi18ModelId(fb) ? fb : API18_IMAGE_EDIT_MODEL_DEFAULT;
}

function refToBuffer(ref) {
    if (!ref) return null;
    if (Buffer.isBuffer(ref)) return ref;
    const raw = typeof ref === 'string' ? ref : ref.base64;
    const b64 = String(raw || '').trim().replace(/^data:[^;]+;base64,/, '');
    if (!b64) return null;
    return Buffer.from(b64, 'base64');
}

function refMime(ref) {
    if (ref && typeof ref === 'object' && !Buffer.isBuffer(ref)) {
        const m = String(ref.mime || ref.mimeType || '').split(';')[0].trim().toLowerCase();
        if (m === 'image/png' || m === 'image/webp' || m === 'image/bmp' || m === 'image/jpeg') return m;
    }
    return 'image/jpeg';
}

function extForMime(mime) {
    if (mime === 'image/png') return 'png';
    if (mime === 'image/webp') return 'webp';
    if (mime === 'image/bmp') return 'bmp';
    return 'jpg';
}

function api18Error(message, status, code) {
    const err = new Error(String(message || 'Api18 生圖失敗').slice(0, 300));
    err.status = status >= 400 && status < 600 ? status : 502;
    if (code) err.code = code;
    return err;
}

async function downloadImageBuffer(url) {
    const res = await fetch(url, { headers: { Accept: 'image/*,application/octet-stream' } });
    if (!res.ok) throw api18Error('下載生圖結果失敗（' + res.status + '）', 502);
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length) throw api18Error('生圖結果為空', 502);
    return buf;
}

/** 暫存參考圖到公開網址；回傳 { urls, cleanup } */
async function stageImagesForApi18(images) {
    const runId = crypto.randomUUID();
    const keys = [];
    const urls = [];
    try {
        for (let i = 0; i < images.length; i += 1) {
            const buf = refToBuffer(images[i]);
            if (!buf || !buf.length) continue;
            if (buf.length > 10 * 1024 * 1024) {
                throw api18Error('參考圖超過 10MB，請換較小的圖片', 400);
            }
            const mime = refMime(images[i]);
            const name = crypto.randomUUID() + '.' + extForMime(mime);
            const up = await objectStorage.uploadToGcsMedia(API18_TMP_BUCKET, runId, buf, mime, name);
            keys.push(up.path);
            urls.push(up.publicUrl);
        }
    } catch (e) {
        await cleanupKeys(keys);
        throw e;
    }
    return {
        urls: urls,
        cleanup: function () { return cleanupKeys(keys); }
    };
}

async function cleanupKeys(keys) {
    await Promise.all((keys || []).map(function (k) {
        return objectStorage.deleteGcsObject(k).catch(function () { return null; });
    }));
}

/**
 * @param {object} opts
 * @param {string} opts.apiKey
 * @param {string} [opts.model]
 * @param {string} opts.prompt
 * @param {Array} opts.images 1～3 張（{ base64, mime } 或 Buffer）
 * @param {string} [opts.negativePrompt]
 * @returns {Promise<{ buffer: Buffer, model: string, cost_usd: number|null, job_id: string|null }>}
 */
async function editImageWithApi18(opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const apiKey = String(o.apiKey || '').trim();
    if (!apiKey) throw api18Error('情境圖服務暫未設定，請稍後再試', 503);
    let prompt = String(o.prompt || '').trim();
    if (!prompt) throw api18Error('人像提示詞為空', 400);
    if (prompt.length > API18_PROMPT_MAX) {
        console.warn('[api18] prompt 超過 ' + API18_PROMPT_MAX + ' 字元（' + prompt.length + '），已截斷');
        prompt = prompt.slice(0, API18_PROMPT_MAX);
    }
    const refs = (Array.isArray(o.images) ? o.images : [o.images]).filter(Boolean).slice(0, 3);
    if (!refs.length) throw api18Error('請上傳一張人像參考圖', 400);
    const model = normalizeApi18ModelId(o.model, API18_IMAGE_EDIT_MODEL_DEFAULT);

    const staged = await stageImagesForApi18(refs);
    try {
        if (!staged.urls.length) throw api18Error('請上傳一張人像參考圖', 400);
        const body = { model: model, prompt: prompt, images: staged.urls };
        const neg = String(o.negativePrompt || '').trim();
        if (neg) body.negative_prompt = neg.slice(0, API18_PROMPT_MAX);

        const ctrl = new AbortController();
        const timer = setTimeout(function () { ctrl.abort(); }, API18_TIMEOUT_MS);
        let res;
        let rawText;
        try {
            res = await fetch(API18_BASE + '/v1/generate?wait=true', {
                method: 'POST',
                headers: {
                    Authorization: 'Bearer ' + apiKey,
                    'Content-Type': 'application/json',
                    Accept: 'application/json'
                },
                body: JSON.stringify(body),
                signal: ctrl.signal
            });
            rawText = await res.text();
        } catch (e) {
            if (e && e.name === 'AbortError') throw api18Error('生圖逾時，請稍後再試', 504);
            throw api18Error('生圖服務連線失敗：' + (e && e.message ? e.message : e), 502);
        } finally {
            clearTimeout(timer);
        }
        let payload = null;
        try { payload = rawText ? JSON.parse(rawText) : null; } catch (_) { payload = null; }

        if (!res.ok) {
            const errObj = payload && payload.error && typeof payload.error === 'object' ? payload.error : null;
            const type = String((errObj && errObj.type) || '').toLowerCase();
            const detail = (errObj && errObj.message) || (payload && payload.message) || rawText || '';
            if (res.status === 401 || res.status === 402 || type === 'invalid_api_key'
                || type === 'insufficient_balance' || type === 'paid_balance_required') {
                console.error('[api18] 金鑰或餘額問題 ' + res.status + ' ' + type + ': ' + String(detail).slice(0, 200));
                throw api18Error('情境圖服務暫未設定，請稍後再試', 503, 'api18_account');
            }
            throw api18Error(detail || ('生圖失敗（' + res.status + '）'), res.status >= 500 ? 502 : res.status, type || null);
        }

        const job = payload && typeof payload === 'object' ? payload : {};
        if (job.status && String(job.status).toLowerCase() === 'failed') {
            const msg = job.error && (job.error.message || job.error);
            throw api18Error(msg || '生圖失敗，請稍後再試', 502);
        }
        const first = Array.isArray(job.data) ? job.data[0] : null;
        const outUrl = first && first.url ? String(first.url).trim() : '';
        if (!outUrl) throw api18Error('生圖結果為空，請稍後再試', 502);
        const buffer = await downloadImageBuffer(outUrl);
        return {
            buffer: buffer,
            model: model,
            cost_usd: typeof job.cost_usd === 'number' ? job.cost_usd : null,
            job_id: job.id ? String(job.id) : null
        };
    } finally {
        await staged.cleanup();
    }
}

module.exports = {
    API18_BASE,
    API18_IMAGE_EDIT_MODEL_DEFAULT,
    isPlausibleApi18ModelId,
    normalizeApi18ModelId,
    editImageWithApi18
};
