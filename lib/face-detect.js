'use strict';

/**
 * 臉部偵測（YuNet，ONNX，onnxruntime-node）＋ 裁臉。
 * 審核友善（Api18）流程：只把「臉部裁圖」交給 FLUX／Gemini，原圖（含服飾）只給 Api18。
 * 模型：lib/models/face_detection_yunet_2023mar.onnx（OpenCV Zoo，MIT）。
 * 輸入固定 640×640、BGR、0–255 float；輸出 cls/obj/bbox/kps × stride 8/16/32。
 */

const path = require('path');
const sharp = require('sharp');

const MODEL_PATH = path.join(__dirname, 'models', 'face_detection_yunet_2023mar.onnx');
const INPUT_SIZE = 640;
const STRIDES = [8, 16, 32];
const SCORE_THRESHOLD = 0.6;
const NMS_THRESHOLD = 0.3;

let sessionPromise = null;

function getSession() {
    if (!sessionPromise) {
        const ort = require('onnxruntime-node');
        sessionPromise = ort.InferenceSession.create(MODEL_PATH, {
            executionProviders: ['cpu'],
            intraOpNumThreads: 1
        }).catch(function (e) {
            sessionPromise = null;
            throw e;
        });
    }
    return sessionPromise;
}

function iou(a, b) {
    const x1 = Math.max(a.x, b.x);
    const y1 = Math.max(a.y, b.y);
    const x2 = Math.min(a.x + a.w, b.x + b.w);
    const y2 = Math.min(a.y + a.h, b.y + b.h);
    const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
    const union = a.w * a.h + b.w * b.h - inter;
    return union > 0 ? inter / union : 0;
}

function nms(boxes) {
    const sorted = boxes.slice().sort(function (p, q) { return q.score - p.score; });
    const keep = [];
    sorted.forEach(function (b) {
        if (keep.every(function (k) { return iou(k, b) < NMS_THRESHOLD; })) keep.push(b);
    });
    return keep;
}

/**
 * @param {Buffer} imageBuffer
 * @returns {Promise<{ width: number, height: number, faces: Array<{x:number,y:number,w:number,h:number,score:number}> }>}
 *   faces 座標為原圖像素，依分數由高到低
 */
async function detectFaces(imageBuffer) {
    const ort = require('onnxruntime-node');
    const meta = await sharp(imageBuffer, { failOn: 'none' }).rotate().metadata();
    const srcW = meta.width || 0;
    const srcH = meta.height || 0;
    if (!srcW || !srcH) return { width: 0, height: 0, faces: [] };

    const scale = Math.min(INPUT_SIZE / srcW, INPUT_SIZE / srcH);
    const rw = Math.max(1, Math.round(srcW * scale));
    const rh = Math.max(1, Math.round(srcH * scale));
    const { data } = await sharp(imageBuffer, { failOn: 'none' })
        .rotate()
        .removeAlpha()
        .resize(rw, rh, { fit: 'fill' })
        .extend({ top: 0, left: 0, bottom: INPUT_SIZE - rh, right: INPUT_SIZE - rw, background: { r: 0, g: 0, b: 0 } })
        .raw()
        .toBuffer({ resolveWithObject: true });

    const plane = INPUT_SIZE * INPUT_SIZE;
    const input = new Float32Array(3 * plane);
    for (let i = 0; i < plane; i += 1) {
        const o = i * 3;
        input[i] = data[o + 2];
        input[plane + i] = data[o + 1];
        input[2 * plane + i] = data[o];
    }
    const session = await getSession();
    const out = await session.run({ input: new ort.Tensor('float32', input, [1, 3, INPUT_SIZE, INPUT_SIZE]) });

    const boxes = [];
    STRIDES.forEach(function (stride) {
        const cls = out['cls_' + stride].data;
        const obj = out['obj_' + stride].data;
        const bbox = out['bbox_' + stride].data;
        const cols = INPUT_SIZE / stride;
        const rows = INPUT_SIZE / stride;
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const idx = r * cols + c;
                const clsScore = Math.min(Math.max(cls[idx], 0), 1);
                const objScore = Math.min(Math.max(obj[idx], 0), 1);
                const score = Math.sqrt(clsScore * objScore);
                if (score < SCORE_THRESHOLD) continue;
                const cx = (c + bbox[idx * 4]) * stride;
                const cy = (r + bbox[idx * 4 + 1]) * stride;
                const w = Math.exp(bbox[idx * 4 + 2]) * stride;
                const h = Math.exp(bbox[idx * 4 + 3]) * stride;
                boxes.push({
                    x: (cx - w / 2) / scale,
                    y: (cy - h / 2) / scale,
                    w: w / scale,
                    h: h / scale,
                    score: score
                });
            }
        }
    });
    const faces = nms(boxes).map(function (b) {
        const x = Math.max(0, b.x);
        const y = Math.max(0, b.y);
        return {
            x: x,
            y: y,
            w: Math.min(srcW - x, b.w),
            h: Math.min(srcH - y, b.h),
            score: b.score
        };
    });
    return { width: srcW, height: srcH, faces: faces };
}

/**
 * 找出最大（面積）的臉並裁出「臉＋頭髮」範圍（矩形）。
 * 上、左右多留給頭髮；下方只留到下巴下一點點，避免把衣服裁進來（FLUX 只該看臉）。
 * @param {Buffer} imageBuffer
 * @param {{ top?: number, side?: number, bottom?: number }} [opts] 以臉框高／寬為單位的外擴倍數
 * @returns {Promise<{ buffer: Buffer, mime: string, face: object, faceCount: number }|null>}
 */
async function cropLargestFace(imageBuffer, opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const topK = typeof o.top === 'number' ? o.top : 1.2;
    const sideK = typeof o.side === 'number' ? o.side : 1.1;
    const bottomK = typeof o.bottom === 'number' ? o.bottom : 0.4;
    const det = await detectFaces(imageBuffer);
    if (!det.faces.length) return null;
    const face = det.faces.slice().sort(function (a, b) { return b.w * b.h - a.w * a.h; })[0];
    const left = Math.max(0, Math.round(face.x - face.w * sideK));
    const right = Math.min(det.width, Math.round(face.x + face.w + face.w * sideK));
    const top = Math.max(0, Math.round(face.y - face.h * topK));
    const bottom = Math.min(det.height, Math.round(face.y + face.h + face.h * bottomK));
    const width = right - left;
    const height = bottom - top;
    if (width < 16 || height < 16) return null;
    const buffer = await sharp(imageBuffer, { failOn: 'none' })
        .rotate()
        .extract({ left: left, top: top, width: width, height: height })
        .jpeg({ quality: 92 })
        .toBuffer();
    return { buffer: buffer, mime: 'image/jpeg', face: face, faceCount: det.faces.length };
}

/**
 * FLUX 要求參考圖每邊至少 256px。小於時等比放大到短邊 256（只放大畫布，不補細節）。
 * @param {Buffer} buffer
 * @param {number} [minSide]
 * @returns {Promise<Buffer>}
 */
async function ensureMinImageSide(buffer, minSide) {
    const min = Math.max(1, Number(minSide) || 256);
    const meta = await sharp(buffer, { failOn: 'none' }).rotate().metadata();
    const w = meta.width || 0;
    const h = meta.height || 0;
    if (!w || !h || (w >= min && h >= min)) return buffer;
    const scale = min / Math.min(w, h);
    return sharp(buffer, { failOn: 'none' })
        .rotate()
        .resize(Math.ceil(w * scale), Math.ceil(h * scale), { kernel: 'lanczos3' })
        .jpeg({ quality: 92 })
        .toBuffer();
}

module.exports = { detectFaces, cropLargestFace, ensureMinImageSide };
