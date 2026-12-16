(function () {
    'use strict';

    function mount(opts) {
        // The Windows Chromium native eyedropper can leave the Windows IME
        // unusable. Keep the platform picker elsewhere.
        if (typeof window.EyeDropper !== 'function' || !/Windows/i.test(navigator.userAgent)) return null;
        var root = document.getElementById('mdcColorModal');
        if (!root || !window.bootstrap || typeof bootstrap.Modal !== 'function') return null;
        var modal = new bootstrap.Modal(root);
        var sliders = Array.from(root.querySelectorAll('[data-mdc-rgb]'));
        var preview = root.querySelector('[data-mdc-color-preview]');
        var capture = root.querySelector('[data-mdc-capture]');
        var canvas = root.querySelector('canvas');
        var hint = root.querySelector('[data-mdc-color-status]');
        var triggers = [];
        var current = null;
        var draft = '';
        var revision = 0;
        var pending = false;
        var stream = null;
        var ctx = canvas.getContext('2d', { willReadFrequently: true });

        function hexFromRgb(rgb) {
            return '#' + Array.from(rgb).slice(0, 3).map(function (v) {
                return Number(v).toString(16).padStart(2, '0');
            }).join('').toUpperCase();
        }

        function setDraft(hex) {
            draft = hex;
            sliders.forEach(function (slider, i) {
                slider.value = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
            });
            preview.style.backgroundColor = hex;
            preview.textContent = hex;
            preview.style.color = (+sliders[0].value * 0.299 + +sliders[1].value * 0.587
                + +sliders[2].value * 0.114) > 140 ? '#000' : '#fff';
        }

        function stopStream(value) {
            if (value) value.getTracks().forEach(function (track) { track.stop(); });
        }

        function refresh() {
            triggers.forEach(function (entry) {
                entry.button.style.backgroundColor = entry.picker.value;
            });
        }

        sliders.forEach(function (slider) {
            slider.addEventListener('input', function () {
                setDraft(hexFromRgb(sliders.map(function (el) { return Number(el.value); })));
            });
        });

        opts.pickers.filter(Boolean).forEach(function (picker) {
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'mdc-color-trigger';
            ['aria-label', 'data-i18n-aria-label'].forEach(function (name) {
                if (picker.hasAttribute(name)) button.setAttribute(name, picker.getAttribute(name));
            });
            button.setAttribute('aria-haspopup', 'dialog');
            picker.before(button);
            picker.hidden = true;
            var entry = { picker: picker, button: button };
            triggers.push(entry);
            button.addEventListener('click', function () {
                current = entry;
                setDraft(picker.value.toUpperCase());
                hint.textContent = '';
                canvas.hidden = true;
                modal.show();
            });
        });

        root.querySelector('[data-mdc-color-apply]').addEventListener('click', function () {
            if (!current) return;
            current.picker.value = draft;
            current.picker.dispatchEvent(new Event('input', { bubbles: true }));
            modal.hide();
        });

        root.addEventListener('hidden.bs.modal', function () {
            ++revision;
            stopStream(stream);
            canvas.hidden = true;
            canvas.width = canvas.height = 1;
            if (current && (document.activeElement === document.body || root.contains(document.activeElement))) {
                current.button.focus({ preventScroll: true });
            }
            current = null;
        });

        capture.hidden = !ctx || !navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function';
        document.getElementById('mdcColorCaptureInfo').hidden = capture.hidden;
        capture.addEventListener('click', async function () {
            if (pending || !current) return;
            pending = true;
            capture.disabled = true;
            var id = revision;
            var video = document.createElement('video');
            var display = null;
            var timeout;
            video.muted = true;
            video.playsInline = true;
            root.classList.add('mdc-color-capturing');
            try {
                display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
                if (id !== revision) return;
                stream = display;
                video.srcObject = display;
                await Promise.race([
                    video.play(),
                    new Promise(function (_, reject) {
                        timeout = setTimeout(function () { reject(new Error('No display frame')); }, 5000);
                    })
                ]);
                if (id !== revision) return;
                if (!video.videoWidth || !video.videoHeight) throw new Error('Empty display frame');
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                ctx.drawImage(video, 0, 0);
                canvas.hidden = false;
                hint.textContent = opts.t('materialCombo.colorSampleHint', '點截圖上的顏色，再按套用。');
            } catch (_) {
                if (id === revision) hint.textContent = opts.t('materialCombo.colorSampleUnavailable', '未取得畫面，仍可手動調色。');
            } finally {
                clearTimeout(timeout);
                stopStream(display);
                stream = null;
                video.srcObject = null;
                root.classList.remove('mdc-color-capturing');
                pending = false;
                capture.disabled = false;
                if (id === revision && document.activeElement === document.body) {
                    capture.focus({ preventScroll: true });
                }
            }
        });

        canvas.addEventListener('click', function (event) {
            if (canvas.hidden || !ctx) return;
            var rect = canvas.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            var x = Math.max(0, Math.min(canvas.width - 1, Math.floor((event.clientX - rect.left) * canvas.width / rect.width)));
            var y = Math.max(0, Math.min(canvas.height - 1, Math.floor((event.clientY - rect.top) * canvas.height / rect.height)));
            setDraft(hexFromRgb(ctx.getImageData(x, y, 1, 1).data));
        });

        refresh();
        return { refresh: refresh };
    }

    window.MatchdoMaterialColorChooser = { mount: mount };
})();
