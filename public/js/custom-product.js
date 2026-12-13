/**
 * 產品設計表單 - 唯一維護的 JS
 * 檔案：public/js/custom-product.js（此檔）
 * 頁面：public/custom-product.html
 * 勿改：public/iStudio-1.0.0/js/custom-product.js
 */
$(document).ready(function () {
    (function hideGuestFreePlanNote() {
        var el = document.getElementById('guestFreePlanNote');
        if (!el || !window.AuthService || typeof AuthService.getSession !== 'function') return;
        AuthService.getSession().then(function (session) {
            if (session && session.access_token) el.classList.add('d-none');
        }).catch(function () {});
    })();
    function t(key) { return (window.i18n && window.i18n.t) ? window.i18n.t(key) : key; }
    function tr(key, fallback) {
        var v = t(key);
        return (v && v !== key) ? v : (fallback || key);
    }
    function tf(key, fallback, map) {
        var s = tr(key, fallback);
        if (map) {
            Object.keys(map).forEach(function (k) {
                s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), String(map[k]));
            });
        }
        return s;
    }

    var _pageModalInstances = {};

    function isModalActuallyVisible(modalEl) {
        if (!modalEl) return false;
        var st = window.getComputedStyle(modalEl);
        return st.display !== 'none' && st.visibility !== 'hidden';
    }

    /** 關閉 modal 後若仍無法捲動：清 backdrop、modal-open、body overflow */
    function unlockPageScroll(force) {
        var anyVisible = false;
        document.querySelectorAll('.modal').forEach(function (m) {
            if (isModalActuallyVisible(m)) anyVisible = true;
        });
        var lb = document.getElementById('matchdo-image-lightbox');
        if (lb && lb.classList.contains('is-open')) anyVisible = true;
        var catSheet = document.querySelector('.cat-bottom-sheet.open');
        if (catSheet) anyVisible = true;
        var backdrops = document.querySelectorAll('.modal-backdrop');
        if (backdrops.length > 1) {
            for (var bi = backdrops.length - 1; bi >= 1; bi--) backdrops[bi].remove();
        }
        if (force || !anyVisible) {
            document.querySelectorAll('.modal-backdrop').forEach(function (b) { b.remove(); });
            document.body.classList.remove('modal-open');
            document.body.style.removeProperty('overflow');
            document.body.style.removeProperty('padding-right');
            document.documentElement.style.removeProperty('overflow');
        }
    }

    function getBootstrapModal(modalEl) {
        if (!modalEl || typeof bootstrap === 'undefined' || !bootstrap.Modal) return null;
        var id = modalEl.id || '';
        if (id && _pageModalInstances[id]) return _pageModalInstances[id];
        var inst = bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
        if (id) _pageModalInstances[id] = inst;
        return inst;
    }

    function showBootstrapModal(modalEl) {
        if (!modalEl) return null;
        var inst = getBootstrapModal(modalEl);
        if (inst) inst.show();
        return inst;
    }

    function bindPageModalsScrollUnlock() {
        document.querySelectorAll('.modal').forEach(function (el) {
            if (el.dataset.scrollUnlockBound === '1') return;
            el.dataset.scrollUnlockBound = '1';
            el.addEventListener('shown.bs.modal', function () {
                var backs = document.querySelectorAll('.modal-backdrop');
                if (backs.length > 1) {
                    for (var i = backs.length - 1; i >= 1; i--) backs[i].remove();
                }
            });
            el.addEventListener('hidden.bs.modal', function () {
                setTimeout(function () { unlockPageScroll(false); }, 100);
            });
        });
    }
    bindPageModalsScrollUnlock();

    let generatedImageData = null;
    // 從廠商頁「用此廠商版型設計」進入時帶入的廠商 id / 名稱（供「從此廠商版型庫選擇」使用）
    var urlParams = typeof window !== 'undefined' && window.location && window.location.search ? new URLSearchParams(window.location.search) : null;
    var refVendorMfrId = urlParams ? (urlParams.get('manufacturer_id') || '').trim() : '';
    var refVendorName = urlParams ? decodeURIComponent(urlParams.get('vendor_name') || '') : '';
    if (refVendorMfrId) {
        $('#btnRefFromThisVendorAssets').removeClass('d-none');
        $('#btnRefFromVendorAssets').addClass('d-none');
    }
    function syncVendorRefButtonLabel() {
        if (!refVendorMfrId) return;
        var label = refVendorName
            ? (refVendorName + tr('customProduct.selectFromVendorBaseSuffix', ' 版型庫選擇'))
            : tr('customProduct.selectFromThisVendorBase', '從此廠商版型庫選擇');
        $('#btnRefFromThisVendorAssets').html('<i class="bi bi-box-seam me-1"></i>' + $('<span></span>').text(label).html());
    }
    syncVendorRefButtonLabel();
    let lastGeneratedImageUrl = null;  // 最近一次生成的圖 URL（供儲存到後端）
    let lastGeneratedPrompt = null;    // 最近一次前端輸入的提示詞（必存）
    let lastGeneratedSeed = null;      // 最近一次使用的 Seed（可重現風格，供儲存）
    let lastGeneratedProductId = null; // 最近一次自動寫入的 custom_products id
    let designShowOnHomepageCanControl = false;

    function readDesignShowOnHomepageChecked() {
        var el = document.getElementById('designShowOnHomepage');
        return !el || !!el.checked;
    }

    function syncDesignShowOnHomepageUi() {
        var $cb = $('#designShowOnHomepage');
        var $hint = $('#designShowOnHomepageHint');
        if (!$cb.length) return;
        if (designShowOnHomepageCanControl) {
            $cb.prop('disabled', false);
            if (!$cb.data('userTouched')) $cb.prop('checked', true);
            $hint.text(tr('customProduct.paidUserShowHint', '付費會員可取消勾選；未勾選的設計稿不會出現在首頁媒體牆'));
        } else {
            $cb.prop('checked', true).prop('disabled', true);
            $hint.text(tr('customProduct.freeUserShowHint', '免費用戶預設展示在首頁，無法取消'));
        }
    }

    function initDesignShowOnHomepageControl() {
        if (typeof canControlDesignShowOnHomepage === 'function') {
            canControlDesignShowOnHomepage().then(function (can) {
                designShowOnHomepageCanControl = !!can;
                syncDesignShowOnHomepageUi();
            }).catch(function () { syncDesignShowOnHomepageUi(); });
        } else {
            syncDesignShowOnHomepageUi();
        }
    }

    function patchDesignShowOnHomepage(productId, checked) {
        if (!productId) return Promise.resolve(false);
        return new Promise(function (resolve) {
            getAuthToken(function (token) {
                if (!token) { resolve(false); return; }
                var url = '/api/custom-products/' + encodeURIComponent(productId) + '?show_on_homepage=' + (checked ? 'true' : 'false');
                fetch(url, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
                    body: JSON.stringify({ show_on_homepage: checked })
                }).then(function (r) { return r.json().then(function (data) { return { ok: r.ok, data: data }; }); })
                    .then(function (res) { resolve(!!res.ok); })
                    .catch(function () { resolve(false); });
            });
        });
    }

    function rememberGeneratedProductFromGallery(imageUrl) {
        if (!imageUrl) return;
        var norm = normalizeGalleryImageUrl(imageUrl);
        if (!norm) return;
        getAuthToken(function (token) {
            if (!token) return;
            fetch('/api/custom-products?gallery=1&limit=8&offset=0', {
                headers: { Authorization: 'Bearer ' + token },
                cache: 'no-store'
            }).then(function (r) { return r.json(); }).then(function (data) {
                var list = (data && data.products) ? data.products : [];
                for (var i = 0; i < list.length; i++) {
                    var p = list[i];
                    var u = galleryProductImageUrl(p);
                    if (u && u === norm) {
                        lastGeneratedProductId = p.id || null;
                        $('#pastGeneratedGallery .past-item-wrap').filter(function () {
                            return readPastItemImageUrl($(this)) === norm;
                        }).attr('data-show-on-homepage', p.show_on_homepage === false ? '0' : '1');
                        break;
                    }
                }
            }).catch(function () {});
        });
    }

    // 設計行為追蹤：再設計進入時設為 true，生圖成功後送 redesign_generate_ok 並可清除
    window.fromRedesign = !!(typeof sessionStorage !== 'undefined' && sessionStorage.getItem('redesignImageUrl'));

    function trackDesignAction(action) {
        try {
            var blob = new Blob([JSON.stringify({ action: action })], { type: 'application/json' });
            if (navigator.sendBeacon) navigator.sendBeacon('/api/track-design-action', blob);
        } catch (e) {}
    }

    function escapeHtmlText(s) {
        return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function staffDebugLangEn() {
        if (window.i18n && typeof window.i18n.getLang === 'function') {
            return window.i18n.getLang() === 'en';
        }
        var lang = (document.documentElement && document.documentElement.lang) || '';
        return lang.toLowerCase().indexOf('en') === 0;
    }

    /** 管理員／測試員：API 回傳 debugFlux 時顯示實際送出的 prompt（須先通過 staff 身分檢查） */
    function buildFluxStaffDebugPreviewHtml(debugFlux) {
        if (!debugFlux || typeof debugFlux !== 'object') return '';
        if (!window.__matchdoFluxStaffDebug) return '';
        var sent = (debugFlux.promptSentToBfl || '').trim();
        var composed = (debugFlux.promptComposed || '').trim();
        if (!sent && !composed) return '';
        var body = '';
        if (sent) {
            body += '<p class="mb-1 text-muted small">' + tr('customProduct.fluxDebugSent', '送出（英譯後）') + '</p><pre class="flux-debug-prompt-pre small mb-2" style="max-height:320px;overflow:auto;white-space:pre-wrap;word-break:break-word;background:#f8f9fa;padding:.5rem;border-radius:4px;border:1px solid #dee2e6;">' + escapeHtmlText(sent) + '</pre>';
        }
        if (composed && composed !== sent) {
            body += '<p class="mb-1 text-muted small">' + tr('customProduct.fluxDebugComposed', '組裝原文（英譯前）') + '</p><pre class="flux-debug-prompt-pre small mb-2" style="max-height:240px;overflow:auto;white-space:pre-wrap;word-break:break-word;background:#f8f9fa;padding:.5rem;border-radius:4px;border:1px solid #dee2e6;">' + escapeHtmlText(composed) + '</pre>';
        }
        if (debugFlux.referenceMap && debugFlux.referenceMap.length) {
            body += '<p class="mb-1 text-muted small">' + tr('customProduct.fluxDebugRefMap', '參考圖對照') + '</p><pre class="small mb-0" style="max-height:160px;overflow:auto;background:#f8f9fa;padding:.5rem;border-radius:4px;border:1px solid #dee2e6;">' + escapeHtmlText(JSON.stringify(debugFlux.referenceMap, null, 2)) + '</pre>';
        }
        return '<details class="mt-2 flux-staff-debug"><summary class="small text-primary" style="cursor:pointer;">' + tr('customProduct.fluxDebugSummary', '管理員：生圖提示詞') + '</summary><div class="mt-2">' + body + '</div></details>';
    }

    function showBootstrapTab(tabEl) {
        if (!tabEl) return;
        var tabId = tabEl.id || '';
        var tabParam = getTabParamFromButtonId(tabId);
        // 廠商版型／商攝：改導獨立頁，不在殼內切 panel
        if (tabParam === 'vendor-styles' || tabParam === 'official-templates' || tabParam === 'material-combo' || tabParam === 'print-asset' || tabParam === 'promo-camera') {
            window.location.assign(buildIndependentUrlForTab(tabParam));
            return;
        }
        var panelMap = {
            'tab-product-design': '#panel-product-design',
            'tab-pattern-extract': '#panel-pattern-extract',
            'tab-design-to-physical': '#panel-design-to-physical',
            'tab-scene-sim': '#panel-scene-sim',
            'tab-promo-image': '#panel-promo-image',
            'tab-vendor-styles': '#panel-vendor-styles',
            'tab-promo-camera': '#panel-promo-camera'
        };
        var targetSel = tabEl.getAttribute('data-bs-target') || panelMap[tabId] || '';
        var groups = document.getElementById('designTabGroups');
        if (groups) {
            groups.querySelectorAll('.nav-link.active').forEach(function (link) {
                link.classList.remove('active');
                link.setAttribute('aria-selected', 'false');
            });
        }
        tabEl.classList.add('active');
        tabEl.setAttribute('aria-selected', 'true');
        var content = document.getElementById('designTabContent');
        if (content) {
            content.querySelectorAll(':scope > .tab-pane').forEach(function (pane) {
                pane.classList.remove('show', 'active');
            });
        }
        if (targetSel) {
            var pane = document.querySelector(targetSel);
            if (pane) pane.classList.add('show', 'active');
        }
        if (typeof bootstrap !== 'undefined' && bootstrap.Tab && tabEl.getAttribute('data-bs-toggle') === 'tab') {
            try {
                if (typeof bootstrap.Tab.getOrCreateInstance === 'function') {
                    bootstrap.Tab.getOrCreateInstance(tabEl).show();
                } else {
                    var inst = bootstrap.Tab.getInstance(tabEl);
                    (inst || new bootstrap.Tab(tabEl)).show();
                }
            } catch (e) { /* ignore */ }
        }
    }

    /** 深連結套用後清掉網址參數，避免 F5 重整又還原上次選擇（廠商版型 Tab 保留 category／browse 供分享與上一頁） */
    function stripDesignDeepLinkParamsFromUrl() {
        if (!urlParams) return;
        var params = new URLSearchParams(window.location.search);
        var tab = (params.get('tab') || 'product-design').trim();
        var keys = ['prototype_asset_id', 'manufacturer_id', 'vendor_name', 'official'];
        if (tab !== 'vendor-styles') {
            keys.push('category_key', 'subcategory_key', 'browse');
        }
        var had = keys.some(function (k) { return !!(params.get(k) || '').trim(); });
        if (!had) return;
        try {
            var base = window.location.pathname || '/custom-product.html';
            var params = new URLSearchParams(window.location.search);
            keys.forEach(function (k) { params.delete(k); });
            if (params.get('tab') === 'product-design') params.delete('tab');
            var q = params.toString();
            var url = q ? base + '?' + q : base;
            if (window.history && window.history.replaceState) {
                window.history.replaceState({}, '', url);
            }
        } catch (e) { /* ignore */ }
    }

    var designDeepLinkStripScheduled = false;
    function scheduleStripDesignDeepLinkFromUrl() {
        if (designDeepLinkStripScheduled) return;
        designDeepLinkStripScheduled = true;
        setTimeout(stripDesignDeepLinkParamsFromUrl, 0);
    }

    // 圖內容分類：與 browse-styles 共用 CustomProductCatPicker（/api/custom-product-categories）
    let categoriesData = [];
    function syncCategoriesDataFromPicker() {
        if (typeof CustomProductCatPicker !== 'undefined' && CustomProductCatPicker.getCategoriesData) {
            var d = CustomProductCatPicker.getCategoriesData();
            if (d && d.length) categoriesData = d;
        }
    }
    var catPickerReadyPromise = null;

    function ensureCatPickerReady() {
        if (!$('#imageCategoryMainList').length) return Promise.resolve(null);
        if (typeof CustomProductCatPicker === 'undefined') return Promise.resolve(null);
        if (catPickerReadyPromise) return catPickerReadyPromise;
        var pendingProto = urlParams && (urlParams.get('prototype_asset_id') || '').trim();
        var urlCatKey = urlParams && (urlParams.get('category_key') || '').trim();
        // 有 prototype_asset_id 時過去會 skip URL 分類 → 永遠落到第一個主分類。
        // URL 已帶 category_key（廠商版型「用此款進行設計」）必須預填。
        catPickerReadyPromise = CustomProductCatPicker.init({
            skipUrlCategoryPrefill: !!pendingProto && !urlCatKey
        }).then(function (vals) {
            syncCategoriesDataFromPicker();
            if (typeof updateVendorStylesCategorySummary === 'function') updateVendorStylesCategorySummary();
            if (typeof loadVendorStylesTabList === 'function' && isVendorStylesTabActive()) {
                loadVendorStylesTabList();
            }
            if (!pendingProto) scheduleStripDesignDeepLinkFromUrl();
            restoreDesignDraftAfterPicker();
            return vals;
        });
        return catPickerReadyPromise;
    }

    (function loadCategories() {
        ensureCatPickerReady();
    })();

    // 參考圖：原型／材料／配件／原圖印刷／風格參考；每類 0～3 張，全站最多 8 張
    var MAX_REF_IMAGES_TOTAL = 8;
    var MAX_REF_IMAGES_PER_SLOT = 3;

    function refSlotsFullMessage() {
        return tf('customProduct.refSlotsFull', '參考圖已滿（每類最多 {perSlot} 張，共 {total} 張）', {
            perSlot: MAX_REF_IMAGES_PER_SLOT,
            total: MAX_REF_IMAGES_TOTAL
        });
    }
    var REF_INTENT_SLOTS = [
        { key: 'prototype', assetKind: 'prototype', titleKey: 'customProduct.refSlotPrototypeTitle', tabKey: 'customProduct.refSlotPrototypeTab', hintKey: 'customProduct.refSlotPrototypeHint', addonPhKey: 'customProduct.refSlotPrototypeAddonPh', titleFb: '主體原型', tabFb: '原型', hintFb: '', addonPhFb: '造型補充（選填）' },
        { key: 'material', assetKind: 'material', titleKey: 'customProduct.refSlotMaterialTitle', tabKey: 'customProduct.refSlotMaterialTab', hintKey: 'customProduct.refSlotMaterialHint', addonPhKey: 'customProduct.refSlotMaterialAddonPh', titleFb: '主體材料', tabFb: '材料', hintFb: '表面面料、皮革', addonPhFb: '材料補充（選填）' },
        { key: 'part', assetKind: 'part', titleKey: 'customProduct.refSlotPartTitle', tabKey: 'customProduct.refSlotPartTab', hintKey: 'customProduct.refSlotPartHint', addonPhKey: 'customProduct.refSlotPartAddonPh', titleFb: '配件／零件', tabFb: '配件', hintFb: '五金、拉鍊、掛繩', addonPhFb: '配件勿寫顏色' },
        { key: 'pattern_print', assetKind: 'other', patternIntent: 'print', titleKey: 'customProduct.refSlotPatternPrintTitle', tabKey: 'customProduct.refSlotPatternPrintTab', hintKey: 'customProduct.refSlotPatternPrintHint', addonPhKey: 'customProduct.refSlotPatternPrintAddonPh', titleFb: '原圖印刷', tabFb: '原圖印刷', hintFb: '圖稿原樣轉印；每張可選原圖／去背／提取重點。位置請寫在上方提示詞', addonPhFb: '位置補充（選填）' },
        { key: 'pattern_style', assetKind: 'other', patternIntent: 'style', titleKey: 'customProduct.refSlotPatternStyleTitle', tabKey: 'customProduct.refSlotPatternStyleTab', hintKey: 'customProduct.refSlotPatternStyleHint', addonPhKey: 'customProduct.refSlotPatternStyleAddonPh', titleFb: '風格參考', tabFb: '風格參考', hintFb: '參考風格設計表面；提示詞可指定方向，或不填由系統設計', addonPhFb: '風格補充（選填）' }
    ];

    function isPatternSlotKey(key) {
        return key === 'pattern_print' || key === 'pattern_style';
    }

    function patternIntentFromSlotKey(key) {
        if (key === 'pattern_style') return 'style';
        if (key === 'pattern_print') return 'print';
        return null;
    }

    function refIntentTabLabel(def) {
        var short = tr(def.tabKey, def.tabFb || '');
        if (short) return short;
        return tr(def.titleKey, def.titleFb);
    }
    function emptyRefSlotGroup() { return { items: [], addon: '' }; }

    var CUSTOMIZATION_LEVEL_DEFS = [
        { key: 'mono_graphic', labelKey: 'customProduct.customLevelMonoGraphic', fb: '單色表面圖文' },
        { key: 'color_graphic', labelKey: 'customProduct.customLevelColorGraphic', fb: '彩色表面圖文' },
        { key: 'color_material', labelKey: 'customProduct.customLevelColorMaterial', fb: '主體顏色／材質' },
        { key: 'size_part', labelKey: 'customProduct.customLevelSizePart', fb: '尺寸／零件' },
        { key: 'form_structure', labelKey: 'customProduct.customLevelFormStructure', fb: '造型／結構' }
    ];
    var refSlots = {
        prototype: emptyRefSlotGroup(),
        material: emptyRefSlotGroup(),
        part: emptyRefSlotGroup(),
        pattern_print: emptyRefSlotGroup(),
        pattern_style: emptyRefSlotGroup()
    };
    var refIntentActiveTab = 'prototype';
    /** 版型訂製程度／工藝（獨立於 refSlots，避免 render 時 source 欄位遺失） */
    var prototypeAnchorMeta = null;

    function clearPrototypeAnchorMeta() {
        prototypeAnchorMeta = null;
    }

    function setPrototypeAnchorMetaFromSource(source) {
        if (!source || !source.vendor_asset_id) return;
        prototypeAnchorMeta = {
            vendor_asset_id: String(source.vendor_asset_id).trim(),
            customization_levels: parseCustomizationLevelsClient(source.customization_levels),
            capabilities: Array.isArray(source.capabilities) ? source.capabilities.slice() : []
        };
    }

    function setPrototypeAnchorMetaFromNode(p) {
        if (!p || !p.id) return;
        prototypeAnchorMeta = {
            vendor_asset_id: String(p.id).trim(),
            customization_levels: parseCustomizationLevelsClient(p.customization_levels),
            capabilities: Array.isArray(p.capabilities) ? p.capabilities.slice() : []
        };
    }

    function getPrototypeMetaForBadges() {
        var anchor = getPrototypeAnchorSource();
        var levels = [];
        var caps = [];
        if (prototypeAnchorMeta && prototypeAnchorMeta.vendor_asset_id) {
            levels = prototypeAnchorMeta.customization_levels || [];
            caps = prototypeAnchorMeta.capabilities || [];
        } else if (anchor) {
            levels = parseCustomizationLevelsClient(anchor.customization_levels);
            caps = Array.isArray(anchor.capabilities) ? anchor.capabilities : [];
        }
        if ((!caps || !caps.length) && prototypeCapabilityOptions && prototypeCapabilityOptions.capabilities && prototypeCapabilityOptions.capabilities.length) {
            caps = prototypeCapabilityOptions.capabilities;
        }
        return { anchor: anchor, levels: levels, caps: caps };
    }

    function ensureRefIntentActiveTab() {
        if (refIntentActiveTab === 'pattern') refIntentActiveTab = 'pattern_print';
        if (!getRefSlotDef(refIntentActiveTab)) refIntentActiveTab = 'prototype';
    }

    function setRefIntentActiveTab(key) {
        if (!getRefSlotDef(key)) return;
        syncRefSlotsFromDom();
        refIntentActiveTab = key;
        renderIntentSlots();
    }

    var VENDOR_PICKER_PAGE_SIZE_KEY = 'matchdo.vendorPickerPageSize';
    var vendorPickerPageSize = 12;
    var vendorPickerOffset = 0;
    var vendorMfrSuggestTimer = null;
    var vendorMfrSuggestSeq = 0;
    var vendorPickerLoadSeq = 0;
    var vendorPickerLastTotal = 0;

    function getRefSlotDef(key) {
        for (var i = 0; i < REF_INTENT_SLOTS.length; i++) {
            if (REF_INTENT_SLOTS[i].key === key) return REF_INTENT_SLOTS[i];
        }
        return null;
    }

    function intentKeyFromAssetKind(kind, patternIntentHint) {
        var k = (kind != null ? String(kind) : '').trim().toLowerCase();
        if (k === 'material') return 'material';
        if (k === 'part') return 'part';
        if (k === 'other') {
            return normalizePatternIntent(patternIntentHint) === 'style' ? 'pattern_style' : 'pattern_print';
        }
        return 'prototype';
    }

    function normalizePatternIntent(v) {
        var s = (v != null ? String(v) : '').trim().toLowerCase();
        return s === 'style' ? 'style' : 'print';
    }

    var PATTERN_APPLY_MODES = ['original', 'remove_bg', 'motif_extract'];

    function normalizePatternApplyMode(v, legacyRemoveBg) {
        var s = (v != null ? String(v) : '').trim().toLowerCase();
        if (PATTERN_APPLY_MODES.indexOf(s) >= 0) return s;
        if (legacyRemoveBg === true) return 'remove_bg';
        return 'original';
    }

    function patternApplyModeLabel(mode) {
        if (mode === 'remove_bg') return tr('customProduct.refPatternApplyRemoveBg', '去背');
        if (mode === 'motif_extract') return tr('customProduct.refPatternApplyMotifExtract', '提取重點');
        return tr('customProduct.refPatternApplyOriginal', '原圖');
    }

    function syncRefSlotPatternApplyModeFromDom() {
        $('#refIntentSlots .ref-pattern-apply-mode-input').each(function () {
            var key = $(this).attr('data-ref-slot');
            var idx = parseInt($(this).attr('data-ref-index'), 10);
            if (key !== 'pattern_print' || !refSlots.pattern_print || !refSlots.pattern_print.items || isNaN(idx) || idx < 0 || idx >= refSlots.pattern_print.items.length) return;
            refSlots.pattern_print.items[idx].pattern_apply_mode = normalizePatternApplyMode($(this).val(), false);
        });
    }

    function syncRefSlotAddonsFromDom() {
        $('#refIntentSlots .ref-slot-addon').each(function () {
            var key = $(this).attr('data-ref-slot');
            if (key && refSlots[key]) refSlots[key].addon = $(this).val() || '';
        });
    }

    function syncRefSlotItemNotesFromDom() {
        $('#refIntentSlots .ref-thumb-note').each(function () {
            var key = $(this).attr('data-ref-slot');
            var idx = parseInt($(this).attr('data-ref-index'), 10);
            if (!key || !refSlots[key] || !refSlots[key].items || isNaN(idx) || idx < 0 || idx >= refSlots[key].items.length) return;
            refSlots[key].items[idx].note = $(this).val() || '';
        });
    }

    function syncRefSlotsFromDom() {
        syncRefSlotAddonsFromDom();
        syncRefSlotItemNotesFromDom();
        syncRefSlotPatternApplyModeFromDom();
    }

    function countTotalRefImages() {
        var n = 0;
        REF_INTENT_SLOTS.forEach(function (def) {
            var g = refSlots[def.key];
            if (g && g.items) n += g.items.length;
        });
        return n;
    }

    function countSlotRefImages(key) {
        var g = refSlots[key];
        return (g && g.items) ? g.items.length : 0;
    }

    function canAddMoreRefImages(slotKey, addCount) {
        addCount = addCount || 1;
        if (!getRefSlotDef(slotKey)) return false;
        if (countSlotRefImages(slotKey) + addCount > MAX_REF_IMAGES_PER_SLOT) return false;
        if (countTotalRefImages() + addCount > MAX_REF_IMAGES_TOTAL) return false;
        return true;
    }

    function getPrototypeAnchorSource() {
        var g = refSlots.prototype;
        if (!g || !g.items || !g.items.length) return null;
        var s = g.items[0].source || {};
        var vid = s.vendor_asset_id ? String(s.vendor_asset_id).trim() : '';
        return vid ? s : null;
    }

    function getPrototypeLockVendorAssetId() {
        var anchor = getPrototypeAnchorSource();
        return anchor ? String(anchor.vendor_asset_id).trim() : '';
    }

    function hasVendorPrototypeLock() {
        var anchor = getPrototypeAnchorSource();
        if (!anchor || !anchor.vendor_asset_id) return false;
        return true;
    }

    var vendorStylesBrowseMode = 'vendor';

    function isVendorStylesOfficialMode() {
        return vendorStylesBrowseMode === 'official';
    }

    function syncVendorStylesBrowseModeUi() {
        var official = isVendorStylesOfficialMode();
        var $vendor = $('#bs-mode-vendor');
        var $official = $('#bs-mode-official');
        
        // 切換實心/空心樣式
        if (official) {
            $vendor.removeClass('btn-primary active').addClass('btn-outline-primary');
            $official.removeClass('btn-outline-primary').addClass('btn-primary active');
        } else {
            $vendor.removeClass('btn-outline-primary').addClass('btn-primary active');
            $official.removeClass('btn-primary active').addClass('btn-outline-primary');
        }
        
        $('#bs-filter-vendor-col').toggleClass('d-none', official);
        $('#bs-filter-official-kind-col').toggleClass('d-none', !official);
        if (official && typeof hideBsManufacturerSuggest === 'function') hideBsManufacturerSuggest();
        var $hint = $('#panel-vendor-styles > p.text-muted.small').first();
        if ($hint.length) {
            $hint.text(official
                ? (tr('customProduct.officialStylesBrowseHint', '平台共用官方版型（顯示名固定「官方版型」）。子分類僅篩選數位原型；有關聯的主產品可看可搭配（產品 MAP）。'))
                : (tr('customProduct.vendorStylesTabHint', '與「設計稿」共用主／子分類（網址會帶入 category_key）。可直接點「變更分類」；點「用此款進行設計」帶入參考圖。')));
        }
    }

    function setVendorStylesBrowseMode(mode) {
        mode = (mode === 'official') ? 'official' : 'vendor';
        vendorStylesBrowseMode = mode;
        vendorStylesTabOffset = 0;
        if (mode === 'official') {
            var $kind = $('#bs-official-asset-kind');
            if ($kind.length && !($kind.val() || '').trim()) $kind.val('prototype');
        }
        syncVendorStylesBrowseModeUi();
    }

    var DESIGN_RETURN_KEY = 'matchdo.designReturnDraft';
    var DESIGN_RETURN_TTL_MS = 2 * 60 * 60 * 1000;

    function draftRefItem(it, keepData) {
        var url = String((it && it.url) || '').trim();
        if (!url) return null;
        if (!keepData && /^data:/i.test(url)) return null;
        var source = null;
        if (it.source && typeof it.source === 'object') {
            source = {};
            Object.keys(it.source).forEach(function (k) {
                var v = it.source[k];
                if (typeof v === 'function') return;
                if (!keepData && typeof v === 'string' && /^data:/i.test(v)) return;
                source[k] = v;
            });
        }
        return {
            url: url,
            note: it.note || '',
            pattern_apply_mode: it.pattern_apply_mode || '',
            source: source
        };
    }

    function collectDesignReturnDraft(keepData) {
        syncRefSlotsFromDom();
        var refs = {};
        REF_INTENT_SLOTS.forEach(function (def) {
            var g = refSlots[def.key];
            var items = [];
            ((g && g.items) || []).forEach(function (it) {
                var row = draftRefItem(it, keepData);
                if (row) items.push(row);
            });
            refs[def.key] = { addon: (g && g.addon) || '', items: items };
        });
        var open = [];
        document.querySelectorAll('.cp-spec-compose > details.cp-spec-block').forEach(function (el) {
            open.push(!!el.open);
        });
        return {
            t: Date.now(),
            prompt: ($('#productPrompt').val() || ''),
            main: ($('#imageCategoryMainSelect').val() || '').trim(),
            sub: ($('#imageCategorySubSelect').val() || '').trim(),
            seed: ($('#generationSeed').val() || ''),
            slot: refIntentActiveTab || 'prototype',
            refs: refs,
            open: open
        };
    }

    /** 離開設計稿去版型列表前先記住描述、分類與參考圖，沒選也能回到同一畫面 */
    function saveDesignDraftForReturn() {
        try {
            sessionStorage.setItem(DESIGN_RETURN_KEY, JSON.stringify(collectDesignReturnDraft(true)));
        } catch (e) {
            try {
                sessionStorage.setItem(DESIGN_RETURN_KEY, JSON.stringify(collectDesignReturnDraft(false)));
            } catch (e2) { /* 容量不足就放棄，仍可進列表 */ }
        }
    }

    function designReturnVisitMatches() {
        var params = new URLSearchParams(window.location.search || '');
        if (params.get('restore_design') === '1') return true;
        var ref = '';
        try { ref = String(document.referrer || ''); } catch (e) { ref = ''; }
        return ref.indexOf('/vendor-styles') !== -1 || ref.indexOf('/official-templates') !== -1;
    }

    function applyDesignReturnDraft(data, partial) {
        if (data.prompt != null) $('#productPrompt').val(data.prompt);
        var seedEl = document.getElementById('generationSeed');
        if (seedEl && data.seed != null) seedEl.value = data.seed;
        if (partial) return;
        if (data.main && typeof CustomProductCatPicker !== 'undefined' && typeof CustomProductCatPicker.setSelection === 'function') {
            CustomProductCatPicker.setSelection(data.main, data.sub || '');
        }
        if (data.refs) {
            REF_INTENT_SLOTS.forEach(function (def) {
                var g = data.refs[def.key];
                if (!g) return;
                if (refSlots[def.key]) refSlots[def.key].addon = g.addon || '';
                var addonInput = document.querySelector('#refIntentSlots .ref-slot-addon[data-ref-slot="' + def.key + '"]');
                if (addonInput) addonInput.value = g.addon || '';
                (g.items || []).forEach(function (it) {
                    var url = String((it && it.url) || '').trim();
                    if (!url) return;
                    if (!addRefImageToSlot(def.key, url, (it && it.source) || { asset_kind: def.assetKind })) return;
                    var items = refSlots[def.key].items;
                    var last = items[items.length - 1];
                    if (!last) return;
                    last.note = (it && it.note) || '';
                    if (def.key === 'pattern_print' && it.pattern_apply_mode) last.pattern_apply_mode = it.pattern_apply_mode;
                });
            });
        }
        if (data.slot && getRefSlotDef(data.slot)) refIntentActiveTab = data.slot;
        if (Array.isArray(data.open)) {
            document.querySelectorAll('.cp-spec-compose > details.cp-spec-block').forEach(function (el, i) {
                if (i < data.open.length) el.open = !!data.open[i];
            });
        }
        renderIntentSlots();
        if (window.CustomProductSpecSummary && typeof window.CustomProductSpecSummary.refresh === 'function') {
            window.CustomProductSpecSummary.refresh();
        }
    }

    function restoreDesignDraftAfterPicker() {
        var raw = null;
        try { raw = sessionStorage.getItem(DESIGN_RETURN_KEY); } catch (e) { return; }
        if (!raw) return;
        var data = null;
        try { data = JSON.parse(raw); } catch (e2) { return; }
        if (!data || !data.t || (Date.now() - Number(data.t)) > DESIGN_RETURN_TTL_MS) {
            try { sessionStorage.removeItem(DESIGN_RETURN_KEY); } catch (e3) {}
            return;
        }
        if (!designReturnVisitMatches()) return;
        var params = new URLSearchParams(window.location.search || '');
        var picked = !!((params.get('prototype_asset_id') || '').trim() || (params.get('vendor_asset_id') || '').trim());
        applyDesignReturnDraft(data, picked);
        try { sessionStorage.removeItem(DESIGN_RETURN_KEY); } catch (e4) {}
        if (params.get('restore_design') === '1' && window.history && window.history.replaceState) {
            params.delete('restore_design');
            var q = params.toString();
            window.history.replaceState({}, '', window.location.pathname + (q ? ('?' + q) : '') + (window.location.hash || ''));
        }
    }

    window.addEventListener('pageshow', function (ev) {
        if (!ev.persisted) return;
        try { sessionStorage.removeItem(DESIGN_RETURN_KEY); } catch (e) {}
    });

    /** 與頂部「廠商版型」Tab 同一動作：就地切換（共用 #imageCategoryMainSelect／Sub），勿整頁重載另組 URL */
    function navigateToVendorStylesTab() {
        var mainKey = ($('#imageCategoryMainSelect').val() || '').trim();
        if (!mainKey) {
            alert(tr('customProduct.selectCategoryFirstForVendorAssets', '請先選擇主分類，再前往廠商版型。'));
            return;
        }
        saveDesignDraftForReturn();
        if (refVendorMfrId) {
            $('#bs-manufacturer-id').val(refVendorMfrId);
            if (refVendorName) $('#bs-manufacturer-name').val(refVendorName);
        }
        var tabEl = document.getElementById('tab-vendor-styles');
        if (!tabEl) return;
        var alreadyOn = isVendorStylesTabActive();
        vendorStylesTabOffset = 0;
        showBootstrapTab(tabEl);
        // 已在該 Tab 時 Bootstrap 可能不觸發 shown.bs.tab，手動重載
        if (alreadyOn && typeof loadVendorStylesTabList === 'function') {
            loadVendorStylesTabList();
        }
    }

    /** 參考槽「廠商版型」：與頂部 Tab 相同；材料／配件且已鎖原型 → 看可搭配 */
    function navigateRefSlotVendorPick(slotKey) {
        if ((slotKey === 'material' || slotKey === 'part') && hasVendorPrototypeLock()) {
            var anchorId = getPrototypeLockVendorAssetId();
            if (!anchorId) {
                if (slotKey && getRefSlotDef(slotKey)) refIntentActiveTab = slotKey;
                setVendorStylesBrowseMode('vendor');
                navigateToVendorStylesTab();
                return;
            }
            var returnTo = encodeURIComponent('/custom-product.html?tab=product-design');
            window.location.href = '/product-tree.html?prototype_asset_id=' + encodeURIComponent(anchorId) + '&return_to=' + returnTo;
            return;
        }
        if (slotKey && getRefSlotDef(slotKey)) refIntentActiveTab = slotKey;
        setVendorStylesBrowseMode('vendor');
        navigateToVendorStylesTab();
    }

    function navigateToVendorStylesOfficialMode() {
        setVendorStylesBrowseMode('official');
        navigateToVendorStylesTab();
    }

    function navigateRefSlotOfficialPick(slotKey) {
        if ((slotKey === 'material' || slotKey === 'part')) {
            var anchor = getPrototypeAnchorSource();
            if (anchor && anchor.official === true && anchor.vendor_asset_id) {
                var returnTo = encodeURIComponent('/custom-product.html?tab=product-design');
                window.location.href = '/product-tree.html?prototype_asset_id=' + encodeURIComponent(String(anchor.vendor_asset_id).trim()) + '&return_to=' + returnTo;
                return;
            }
        }
        if (slotKey && getRefSlotDef(slotKey)) refIntentActiveTab = slotKey;
        var def = slotKey ? getRefSlotDef(slotKey) : null;
        var $kind = $('#bs-official-asset-kind');
        if ($kind.length) {
            if (def && def.assetKind && def.assetKind !== 'other') $kind.val(def.assetKind);
            else $kind.val('prototype');
        }
        navigateToVendorStylesOfficialMode();
    }

    function getPrototypeLockLevelsSet() {
        var anchor = getPrototypeAnchorSource();
        if (!anchor) return {};
        var set = {};
        parseCustomizationLevelsClient(anchor.customization_levels).forEach(function (k) { set[k] = true; });
        return set;
    }

    var prototypeLinkSummary = { material_count: 0, part_count: 0, loaded: false };
    var prototypeLinkSummaryLoading = false;
    var prototypeCapabilityOptions = { capabilities: [], custom_labels: [] };
    var prototypeCapabilityLoadSeq = 0;

    function clearPrototypeCapabilityPicker() {
        prototypeCapabilityOptions = { capabilities: [], custom_labels: [] };
        var $box = $('#refCapabilityPicker');
        var $opts = $('#refCapabilityOptions');
        if ($box.length) $box.addClass('d-none');
        if ($opts.length) $opts.empty();
    }

    /** 顯示版型訂製程度和工藝能力（只讀標籤） */
    function renderPrototypeMetaDisplay(prototypeData) {
        var $wrap = $('#prototypeMetaDisplay');
        var $capBadges = $('#prototypeCapabilitiesBadges');
        if (!$wrap.length) return;
        
        // 處理訂製程度：將有數據的標亮
        var levels = prototypeData.customization_levels || [];
        var levelSet = {};
        levels.forEach(function(k) { levelSet[k] = true; });
        
        $wrap.find('[data-level]').each(function() {
            var $badge = $(this);
            var level = $badge.attr('data-level');
            if (levelSet[level]) {
                // 有數據：藍色亮色
                $badge.removeClass('bg-light text-secondary').addClass('bg-primary-subtle text-primary');
            } else {
                // 無數據：灰色
                $badge.removeClass('bg-primary-subtle text-primary').addClass('bg-light text-secondary');
            }
        });
        
        // 處理工藝能力：有數據才顯示，超過3個摺疊
        var caps = prototypeData.capabilities || [];
        if (caps.length === 0) {
            $capBadges.html('');
        } else if (caps.length <= 3) {
            var html = caps.map(function(c) {
                var name = c.name || c.key || '';
                var safe = String(name).replace(/</g, '&lt;').replace(/>/g, '&gt;');
                return '<span class="badge bg-secondary-subtle text-secondary border me-1 mb-1" style="font-size:.7rem">' + safe + '</span>';
            }).join('');
            $capBadges.html(html);
        } else {
            // 超過3個：顯示前3個 + 「+N」
            var html = caps.slice(0, 3).map(function(c) {
                var name = c.name || c.key || '';
                var safe = String(name).replace(/</g, '&lt;').replace(/>/g, '&gt;');
                return '<span class="badge bg-secondary-subtle text-secondary border me-1 mb-1" style="font-size:.7rem">' + safe + '</span>';
            }).join('');
            var remaining = caps.length - 3;
            html += '<span class="badge bg-secondary-subtle text-secondary border mb-1" style="font-size:.7rem">+' + remaining + '</span>';
            $capBadges.html(html);
        }
    }

    function clearPrototypeMetaDisplay() {
        var $wrap = $('#prototypeMetaDisplay');
        if (!$wrap.length) return;
        
        // 將所有訂製程度恢復為灰色
        $wrap.find('[data-level]').removeClass('bg-primary-subtle text-primary').addClass('bg-light text-secondary');
        
        // 清空工藝標籤
        $('#prototypeCapabilitiesBadges').html('');
    }

    function collectSelectedCapabilitiesForGenerate() {
        var keys = [];
        var customs = [];
        $('#refCapabilityOptions input[data-cap-key]:checked').each(function () {
            var k = ($(this).attr('data-cap-key') || '').trim();
            if (k) keys.push(k);
        });
        $('#refCapabilityOptions input[data-cap-custom]:checked').each(function () {
            var lbl = ($(this).attr('data-cap-custom') || '').trim();
            if (lbl) customs.push(lbl);
        });
        return { keys: keys, custom_labels: customs };
    }

    function renderPrototypeCapabilityPicker(data) {
        var $box = $('#refCapabilityPicker');
        var $opts = $('#refCapabilityOptions');
        if (!$box.length || !$opts.length) return;
        var caps = (data && data.capabilities) ? data.capabilities : [];
        var customs = (data && data.custom_labels) ? data.custom_labels : [];
        if (!caps.length && !customs.length) {
            $box.addClass('d-none');
            $opts.empty();
            return;
        }
        $opts.empty();
        var customTag = tr('customProduct.refCapabilityCustomTag', '自填');
        caps.forEach(function (c) {
            if (!c || !c.key) return;
            var lbl = (c.label || c.key).replace(/</g, '&lt;');
            var id = 'ref-cap-' + String(c.key).replace(/[^a-zA-Z0-9_-]/g, '_');
            $opts.append(
                '<div class="form-check form-check-inline">' +
                '<input class="form-check-input" type="checkbox" id="' + id + '" data-cap-key="' +
                String(c.key).replace(/"/g, '&quot;') + '" checked>' +
                '<label class="form-check-label small" for="' + id + '">' + lbl + '</label></div>'
            );
        });
        customs.forEach(function (c, idx) {
            var lblRaw = (c && c.label) ? String(c.label) : '';
            if (!lblRaw) return;
            var lbl = lblRaw.replace(/</g, '&lt;');
            var id = 'ref-cap-custom-' + idx;
            $opts.append(
                '<div class="form-check form-check-inline">' +
                '<input class="form-check-input" type="checkbox" id="' + id + '" data-cap-custom="' +
                lblRaw.replace(/"/g, '&quot;') + '" checked>' +
                '<label class="form-check-label small" for="' + id + '">' + lbl +
                ' <span class="text-muted">(' + customTag.replace(/</g, '&lt;') + ')</span></label></div>'
            );
        });
        $box.removeClass('d-none');
    }

    function refreshPrototypeCapabilityPicker(done) {
        var id = getPrototypeLockVendorAssetId();
        if (!id) {
            clearPrototypeCapabilityPicker();
            if (typeof done === 'function') done();
            return;
        }
        var seq = ++prototypeCapabilityLoadSeq;
        fetch('/api/vendor-assets/' + encodeURIComponent(id) + '/design-capabilities')
            .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d || {} }; }); })
            .then(function (res) {
                if (seq !== prototypeCapabilityLoadSeq) return;
                if (!res.ok) {
                    clearPrototypeCapabilityPicker();
                    return;
                }
                prototypeCapabilityOptions = {
                    capabilities: res.data.capabilities || [],
                    custom_labels: res.data.custom_labels || []
                };
                if (prototypeAnchorMeta && res.data.capabilities && res.data.capabilities.length) {
                    prototypeAnchorMeta.capabilities = res.data.capabilities.slice();
                }
                renderPrototypeCapabilityPicker(prototypeCapabilityOptions);
            })
            .catch(function () {
                if (seq !== prototypeCapabilityLoadSeq) return;
                clearPrototypeCapabilityPicker();
            })
            .finally(function () {
                if (seq === prototypeCapabilityLoadSeq && typeof done === 'function') done();
            });
    }

    function clearPrototypeLinkSummary() {
        prototypeLinkSummary = { material_count: 0, part_count: 0, loaded: false };
        prototypeLinkSummaryLoading = false;
        clearPrototypeCapabilityPicker();
    }

    function isRefTabCoveredByVendorAssociation(tabKey) {
        if (!hasVendorPrototypeLock() || !prototypeLinkSummary.loaded) return false;
        if (tabKey === 'material') return prototypeLinkSummary.material_count > 0;
        if (tabKey === 'part') return prototypeLinkSummary.part_count > 0;
        return false;
    }

    function refreshPrototypeLinkSummary(done) {
        var id = getPrototypeLockVendorAssetId();
        if (!id) {
            clearPrototypeLinkSummary();
            if (typeof done === 'function') done();
            return;
        }
        var anchor = getPrototypeAnchorSource();
        var url = '/api/vendor-assets/prototype-link-summary?prototype_asset_id=' + encodeURIComponent(id);
        if (anchor && anchor.manufacturer_id) {
            url += '&manufacturer_id=' + encodeURIComponent(anchor.manufacturer_id);
        }
        prototypeLinkSummaryLoading = true;
        fetch(url).then(function (r) { return r.json(); }).then(function (data) {
            prototypeLinkSummary = {
                material_count: Number(data && data.material_count) || 0,
                part_count: Number(data && data.part_count) || 0,
                loaded: true
            };
        }).catch(function () {
            prototypeLinkSummary.loaded = true;
        }).finally(function () {
            prototypeLinkSummaryLoading = false;
            refreshPrototypeCapabilityPicker(done);
        });
    }

    function isRefTabScopeHighlighted(tabKey) {
        if (!hasVendorPrototypeLock()) return false;
        var set = getPrototypeLockLevelsSet();
        if (tabKey === 'prototype') return true;
        if (tabKey === 'material') return !!set.color_material;
        if (tabKey === 'part') return !!set.size_part;
        if (tabKey === 'pattern_print' || tabKey === 'pattern_style') return !!(set.mono_graphic || set.color_graphic);
        return false;
    }

    /** 無關聯時：依主產品 customization_levels；有關聯該類材／配則視為已提供 */
    function isRefSlotSupportedByPrototypeLock(slotKey) {
        if (!slotKey || slotKey === 'prototype') return true;
        if (!hasVendorPrototypeLock()) return true;
        if (isRefTabCoveredByVendorAssociation(slotKey)) return true;
        return isRefTabScopeHighlighted(slotKey);
    }

    function shouldShowRefTabScopeWarn(slotKey) {
        if (!slotKey || slotKey === 'prototype' || !hasVendorPrototypeLock()) return false;
        if (prototypeLinkSummaryLoading) return false;
        return !isRefSlotSupportedByPrototypeLock(slotKey);
    }

    function getRefSlotScopeLevelKeys(slotKey) {
        if (slotKey === 'material') return ['color_material'];
        if (slotKey === 'part') return ['size_part'];
        if (slotKey === 'pattern_print' || slotKey === 'pattern_style') return ['mono_graphic', 'color_graphic'];
        return [];
    }

    function getUnsupportedRefSlotLevelLabels(slotKey) {
        return getRefSlotScopeLevelKeys(slotKey).map(function (k) { return customizationLevelLabel(k); }).join(tr('customProduct.levelListSep', '、'));
    }

    function getUnsupportedRefSlotWarningText(slotKey, variant) {
        if (!slotKey || slotKey === 'prototype' || isRefSlotSupportedByPrototypeLock(slotKey)) return '';
        var def = getRefSlotDef(slotKey);
        if (!def) return '';
        var anchor = getPrototypeAnchorSource();
        var title = (anchor && anchor.title) ? String(anchor.title).trim() : tr('customProduct.refSlotPrototypeTab', '原型');
        var levels = getUnsupportedRefSlotLevelLabels(slotKey);
        var tab = tr(def.tabKey, def.tabFb);
        var tpl;
        if (variant === 'alert') {
            tpl = tr('customProduct.refSlotUnsupportedOnAddAlert',
                '廠商對數位原型「{title}」未開放「{levels}」訂製。您仍可使用「{tab}」參考，生圖後請向廠商確認能否製造。');
        } else if (variant === 'generate') {
            tpl = tr('customProduct.refSlotUnsupportedGenerateItem',
                '「{tab}」參考：廠商未開放「{levels}」訂製');
        } else if (variant === 'picker') {
            tpl = tr('customProduct.refSlotUnsupportedPickerHint',
                '此數位原型的廠商未開放「{levels}」訂製。仍可選「{tab}」素材作參考，但廠商可能無法製造。');
        } else if (variant === 'muted') {
            tpl = tr('customProduct.refSlotUnsupportedMutedHint',
                '此數位原型的廠商未開放「{levels}」訂製。您仍可在「{tab}」上傳參考，但廠商可能無法依此製造。');
        } else {
            tpl = tr('customProduct.refSlotUnsupportedActiveWarning',
                '廠商對數位原型「{title}」未開放「{levels}」訂製。已加入的「{tab}」參考仍可生圖，但廠商可能無法製造。');
        }
        return tpl.replace(/\{title\}/g, title).replace(/\{levels\}/g, levels).replace(/\{tab\}/g, tab);
    }

    function showRefScopeWarnDetail(message) {
        if (!message) return;
        var body = document.getElementById('refScopeWarnModalBody');
        if (body) body.textContent = message;
        var el = document.getElementById('refScopeWarnModal');
        if (showBootstrapModal(el)) return;
        alert(message);
    }

    function createRefScopeWarnBtn(message) {
        var label = tr('customProduct.refScopeWarnAria', '超出廠商訂製範圍，點擊查看說明');
        return $('<button type="button" class="btn btn-link p-0 ref-scope-warn-btn flex-shrink-0"></button>')
            .attr('aria-label', label)
            .attr('title', label)
            .html('⚠️')
            .on('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                showRefScopeWarnDetail(message);
            });
    }

    function refSlotHasCustomizationContent(slotKey) {
        var g = refSlots[slotKey];
        if (!g) return false;
        if (g.items && g.items.length) return true;
        return !!((g.addon || '').trim());
    }

    function collectUnsupportedRefSlotWarnings() {
        var lines = [];
        REF_INTENT_SLOTS.forEach(function (def) {
            if (def.key === 'prototype') return;
            if (!refSlotHasCustomizationContent(def.key)) return;
            if (isRefSlotSupportedByPrototypeLock(def.key)) return;
            var line = getUnsupportedRefSlotWarningText(def.key, 'generate');
            if (line) lines.push(line);
        });
        return lines;
    }

    function alertUnsupportedRefScopeBeforeGenerate() {
        var lines = collectUnsupportedRefSlotWarnings();
        if (!lines.length) return;
        var tpl = tr('customProduct.refSlotUnsupportedGenerateWarn',
            '以下參考涉及廠商未開放的訂製項目（仍可繼續生圖）：\n\n{list}\n\n下單前請向廠商確認能否製造。');
        showRefScopeWarnDetail(tpl.replace('{list}', lines.join('\n')));
    }

    function updateVendorPickerUnsupportedScopeHint() {
        var $hint = $('#vendorAssetsPickerUnsupportedScopeHint');
        if (!$hint.length) return;
        var slot = null;
        try { slot = window.__refImportTargetSlot; } catch (e) { slot = null; }
        $hint.empty();
        if (!slot || slot === 'prototype' || !shouldShowRefTabScopeWarn(slot)) {
            $hint.addClass('d-none');
            return;
        }
        var msg = getUnsupportedRefSlotWarningText(slot, 'picker');
        if (!msg) {
            $hint.addClass('d-none');
            return;
        }
        $hint.removeClass('d-none').append(createRefScopeWarnBtn(msg));
    }

    function validatePrototypeSlotAdd(source) {
        var g = refSlots.prototype;
        if (!g || !g.items || !g.items.length) return true;
        var lock = getPrototypeLockVendorAssetId();
        var vid = source && source.vendor_asset_id ? String(source.vendor_asset_id).trim() : '';
        if (lock) {
            if (vid && vid !== lock) {
                var title = (g.items[0].source && g.items[0].source.title) || '';
                var tpl = tr('customProduct.prototypeLockDifferentAsset',
                    '原型已鎖定為「{title}」，無法加入其他數位原型。請先清空「原型」類別後再換。');
                alert(tpl.replace('{title}', title || tr('customProduct.refSlotPrototypeTab', '原型')));
                return false;
            }
            return true;
        }
        if (vid) {
            alert(tr('customProduct.prototypeNeedVendorFirst',
                '原型已使用本機上傳的圖片。若要使用廠商數位原型，請先清空「原型」類別，再從素材庫選擇。'));
            return false;
        }
        return true;
    }

    function isDesignerSelectableImageItem(it) {
        if (typeof MatchdoImageLinkGroups !== 'undefined' && MatchdoImageLinkGroups.isImageItemDesignerSelectable) {
            return MatchdoImageLinkGroups.isImageItemDesignerSelectable(it);
        }
        if (!(it && it.url)) return false;
        if (it.designer_selectable === false) return false;
        if (it.coverGridCompose) return false;
        if (/^(多色色卡|多色展示)/.test(String((it.label || '')).trim())) return false;
        return true;
    }

    function filterPrototypeVendorImageItems(imageItems) {
        var existing = {};
        (refSlots.prototype.items || []).forEach(function (it) {
            var u = ((it.source && it.source.image_url) || it.url || '').trim();
            if (u) existing[u] = true;
        });
        return (imageItems || []).filter(function (it) {
            var u = (it.url || '').trim();
            return u && !existing[u] && isDesignerSelectableImageItem(it);
        });
    }

    function filterSelectableVendorImageItems(imageItems) {
        return (imageItems || []).filter(function (it) {
            return isDesignerSelectableImageItem(it);
        });
    }

    /** 選圖彈窗：僅展示圖仍列出供預覽，但不可勾選 */
    function isVendorPickDisplayOnlyItem(it) {
        return !!(it && it.url) && !isDesignerSelectableImageItem(it);
    }

    function clearRefSlot(key) {
        if (!refSlots[key]) return;
        refSlots[key] = emptyRefSlotGroup();
        if (key === 'prototype') {
            clearPrototypeLinkSummary();
            clearPrototypeMetaDisplay();
            clearPrototypeAnchorMeta();
        }
    }

    function formatMaterialComboAddon(combo) {
        if (!combo || !combo.main) return '';
        var sep = tr('customProduct.listSep', '；');
        var parts = [];
        if (combo.swatch_mode === 'mixed' && combo.mix && Array.isArray(combo.mix.colors)) {
            parts.push(tr('customProduct.materialComboMixedFull', '全幅混色'));
            combo.mix.colors.forEach(function (c) {
                if (!c || !c.hex) return;
                var roleLbl = c.role === 'main' ? tr('customProduct.materialComboRoleMain', '主色')
                    : (c.role === 'accent' ? tr('customProduct.materialComboRoleAccent', '配色') : tr('customProduct.materialComboRoleThird', '輔色'));
                parts.push(roleLbl + ' ' + c.hex + (c.weight != null ? ' ' + c.weight + '%' : ''));
            });
            if (combo.main.material) parts.push(combo.main.material);
            return parts.join(sep);
        }
        if (combo.main.hex || combo.main.material) {
            parts.push(tf('customProduct.materialComboMainLine', '主色 {hex} {material}', {
                hex: combo.main.hex || '',
                material: combo.main.material || ''
            }).trim());
        }
        if (combo.accent && (combo.accent.hex || combo.accent.material)) {
            parts.push(tf('customProduct.materialComboAccentLine', '配色 {hex} {material}', {
                hex: combo.accent.hex || '',
                material: combo.accent.material || ''
            }).trim());
        }
        if (combo.third && (combo.third.hex || combo.third.material)) {
            parts.push(tf('customProduct.materialComboThirdLine', '輔色 {hex} {material}', {
                hex: combo.third.hex || '',
                material: combo.third.material || ''
            }).trim());
        }
        if (Array.isArray(combo.transitions) && combo.transitions.length) {
            combo.transitions.forEach(function (trRow) {
                if (!trRow || !trRow.edge) return;
                if (trRow.mode === 'gradient') {
                    var edgeLbl = trRow.edge === 'main_accent'
                        ? tr('customProduct.materialComboEdgeMainAccent', '主↔配')
                        : tr('customProduct.materialComboEdgeAccentThird', '配↔輔');
                    parts.push(tf('customProduct.materialComboGradient', '{edge}漸層 {pct}%', {
                        edge: edgeLbl,
                        pct: trRow.span_pct != null ? trRow.span_pct : 12
                    }));
                } else if (trRow.boundary) {
                    parts.push(tf('customProduct.materialComboBoundary', '分界：{text}', { text: trRow.boundary }));
                }
            });
        } else if (combo.boundary) {
            parts.push(tf('customProduct.materialComboBoundary', '分界：{text}', { text: combo.boundary }));
        }
        return parts.join(sep);
    }

    function parseMaterialComboFromItem(item) {
        if (!item) return null;
        var sem = item.image_semantics_json;
        if (typeof sem === 'string') {
            try { sem = JSON.parse(sem); } catch (e) { return null; }
        }
        return (sem && sem.material_combo && sem.material_combo.main) ? sem.material_combo : null;
    }

    async function applyDesignDualColorImport() {
        if (!window.MatchdoDualColorImport) return false;
        var meta = MatchdoDualColorImport.peekImportMeta();
        if (!meta || meta.returnTarget !== 'design') return false;
        var blobs = await MatchdoDualColorImport.loadImportBlobs();
        if (!blobs.flux) {
            await MatchdoDualColorImport.clearImport();
            return false;
        }
        var combo = meta.material_combo && meta.material_combo.main ? meta.material_combo : {
            version: 1,
            layout: 'top_75_bottom_25',
            main: { hex: meta.mainHex || '', material: meta.mainMaterial || '' },
            accent: { hex: meta.accentHex || '', material: meta.accentMaterial || '' }
        };
        if (!combo.transitions && (meta.boundary || '').trim()) combo.boundary = meta.boundary.trim();
        if (meta.transitions) combo.transitions = meta.transitions;
        if (meta.materialLinks) combo.material_links = meta.materialLinks;
        var dataUrl = await new Promise(function (resolve, reject) {
            var reader = new FileReader();
            reader.onload = function () { resolve(reader.result); };
            reader.onerror = function () { reject(new Error('read failed')); };
            reader.readAsDataURL(blobs.flux);
        }).catch(function () { return null; });
        if (!dataUrl || typeof dataUrl !== 'string') {
            await MatchdoDualColorImport.clearImport();
            return false;
        }
        var sourceMeta = {
            asset_kind: 'material',
            title: meta.label || tr('nav.materialCombination', '材料組合'),
            material_combo: combo
        };
        var storageUrl = (meta.redrawPreviewStorageUrl || '').trim();
        if (storageUrl) sourceMeta.image_url = storageUrl;
        var added = addRefImageToSlot('material', dataUrl, sourceMeta);
        if (!added) {
            await MatchdoDualColorImport.clearImport();
            return false;
        }
        refSlots.material.addon = formatMaterialComboAddon(combo);
        refIntentActiveTab = 'material';
        await MatchdoDualColorImport.clearImport();
        renderIntentSlots();
        return true;
    }

    function addRefImageToSlot(key, url, source) {
        if (!refSlots[key] || !url) return false;
        if (!canAddMoreRefImages(key, 1)) return false;
        if (key === 'prototype' && !validatePrototypeSlotAdd(source || {})) return false;
        var def = getRefSlotDef(key);
        var finalSource = Object.assign({ asset_kind: def ? def.assetKind : 'prototype' }, source || {});
        if (key === 'prototype' && finalSource.vendor_asset_id) {
            setPrototypeAnchorMetaFromSource(finalSource);
        }
        refSlots[key].items.push({
            url: url,
            note: '',
            pattern_apply_mode: key === 'pattern_print' ? 'original' : undefined,
            source: finalSource
        });
        return true;
    }

    function removeRefImageFromSlot(key, index) {
        var g = refSlots[key];
        if (!g || !g.items || index < 0 || index >= g.items.length) return;
        g.items.splice(index, 1);
        if (key === 'prototype') refreshPrototypeLinkSummary();
    }

    function getRefKindCounts() {
        syncRefSlotsFromDom();
        var c = { prototype: 0, material: 0, part: 0, other: 0, total: 0 };
        REF_INTENT_SLOTS.forEach(function (def) {
            var n = countSlotRefImages(def.key);
            if (!n) return;
            c.total += n;
            if (isPatternSlotKey(def.key)) c.other += n;
            else c[def.key] += n;
        });
        return c;
    }

    function slotLabelForRow(row) {
        var def = getRefSlotDef(row.slotKey);
        return def ? tr(def.tabKey, def.tabFb) : row.slotKey;
    }

    function buildSuggestedPrompt() {
        var rows = collectOrderedRefItemsWithIndex();
        if (!rows.length) return '';
        var parts = [
            tr('customProduct.refCatalogCompositeHint', '2×2 四格皆同一合成成品，僅 Split-view 視角不同；參考圖只提供特徵，不可各格各秀一張參考圖')
        ];
        rows.forEach(function (row, idx) {
            var n = idx + 1;
            var slotLbl = slotLabelForRow(row);
            var note = (row.item.note || '').trim();
            if (row.slotKey === 'pattern_print') {
                var printHint = tr('customProduct.refPatternPrintExactHint', '將 image {n} 的圖稿原樣轉印至主產品表面').replace('{n}', String(n));
                var applyMode = normalizePatternApplyMode(row.item && row.item.pattern_apply_mode, row.item && row.item.pattern_remove_bg);
                var modeHint = patternApplyModeLabel(applyMode);
                parts.push('image ' + n + '（' + slotLbl + '）' + (note ? '：' + note : '：' + printHint + '；' + modeHint));
            } else if (row.slotKey === 'pattern_style') {
                var styleHint = tr('customProduct.refPatternStyleHint', '參考風格設計主產品表面；提示詞可指定方向，或不填由系統設計');
                parts.push('image ' + n + '（' + slotLbl + '）' + (note ? '：' + note : '：' + styleHint));
            } else {
                parts.push('image ' + n + '（' + slotLbl + '）' + (note ? '：' + note : ''));
            }
        });
        REF_INTENT_SLOTS.forEach(function (def) {
            var addon = (refSlots[def.key].addon || '').trim();
            if (!addon) return;
            parts.push(tr(def.titleKey, def.titleFb) + '：' + addon);
        });
        return parts.join('\n');
    }

    function appendPromptFragment(fragment, target) {
        var frag = (fragment || '').trim();
        if (!frag) return;
        var $ta;
        if (target === 'main' || !target) $ta = $('#productPrompt');
        else $ta = $('#refIntentSlots .ref-slot-addon[data-ref-slot="' + target + '"]');
        if (!$ta.length) return;
        var cur = ($ta.val() || '').trim();
        if (!cur) $ta.val(frag);
        else if (cur.indexOf(frag) < 0) $ta.val(cur + (/[，,。．.\s]$/.test(cur) ? '' : '，') + frag);
        if (target && target !== 'main' && refSlots[target]) refSlots[target].addon = $ta.val() || '';
        $ta.trigger('input');
    }

    /** 與 server reorderFluxReferenceInputs 一致：原型→配件→材料→原圖印刷→風格參考 */
    function refSlotPayloadRank(slotKey) {
        if (slotKey === 'prototype') return 0;
        if (slotKey === 'part') return 1;
        if (slotKey === 'material') return 2;
        if (slotKey === 'pattern_print') return 3;
        if (slotKey === 'pattern_style') return 4;
        return 5;
    }

    function collectOrderedRefItemsWithIndex() {
        syncRefSlotsFromDom();
        var items = [];
        REF_INTENT_SLOTS.forEach(function (def) {
            var g = refSlots[def.key];
            if (!g || !g.items.length) return;
            var rank = refSlotPayloadRank(def.key);
            g.items.forEach(function (item) {
                if (!item || !item.url) return;
                items.push({ rank: rank, item: item, slotKey: def.key });
            });
        });
        items.sort(function (a, b) { return a.rank - b.rank; });
        return items.slice(0, MAX_REF_IMAGES_TOTAL);
    }

    function composeUserPromptForGenerate() {
        syncRefSlotsFromDom();
        var main = ($('#productPrompt').val() || '').trim();
        var addonLines = REF_INTENT_SLOTS.map(function (def) {
            var a = (refSlots[def.key].addon || '').trim();
            if (!a) return '';
            return tr(def.titleKey, def.titleFb) + '：' + a;
        }).filter(Boolean);
        var perImageLines = [];
        collectOrderedRefItemsWithIndex().forEach(function (row) {
            var note = (row.item.note || '').trim();
            if (!note) return;
            var def = getRefSlotDef(row.slotKey);
            var slotLabel = def ? tr(def.titleKey, def.titleFb) : row.slotKey;
            perImageLines.push(slotLabel + '：' + note);
        });
        var blocks = [main].concat(addonLines).concat(perImageLines).filter(Boolean);
        return blocks.length ? blocks.join('\n') : '';
    }

    function collectReferencePayload() {
        syncRefSlotsFromDom();
        var items = [];
        REF_INTENT_SLOTS.forEach(function (def) {
            var g = refSlots[def.key];
            if (!g || !g.items.length) return;
            var rank = refSlotPayloadRank(def.key);
            g.items.forEach(function (item) {
                if (!item || !item.url) return;
                var note = (item.note || '').trim();
                var pixelUrl = String(item.url || '').trim();
                var declaredUrl = String((item.source && item.source.image_url) || '').trim();
                /* data URL 已在 referenceImages；再寫進 image_url 會讓同一張圖佔兩份，約 4MB 的檔會超過 10MB */
                var imageUrlForPayload;
                if (declaredUrl && !/^data:/i.test(declaredUrl)) imageUrlForPayload = declaredUrl;
                else if (pixelUrl && !/^data:/i.test(pixelUrl)) imageUrlForPayload = pixelUrl;
                var srcPayload = Object.assign({}, item.source || {}, {
                        asset_kind: def.assetKind,
                        image_url: imageUrlForPayload,
                        vendor_asset_id: item.source && item.source.vendor_asset_id ? item.source.vendor_asset_id : undefined,
                        title: item.source && item.source.title ? item.source.title : undefined,
                        gallery_label: item.source && item.source.gallery_label ? item.source.gallery_label : undefined,
                        image_label: item.source && item.source.image_label ? item.source.image_label : undefined,
                        user_note: note || undefined
                    });
                if (def.patternIntent) {
                    srcPayload.pattern_intent = def.patternIntent;
                }
                if (def.key === 'pattern_print') {
                    var applyMode = normalizePatternApplyMode(item && item.pattern_apply_mode, item && item.pattern_remove_bg);
                    srcPayload.pattern_apply_mode = applyMode;
                    if (applyMode === 'remove_bg') srcPayload.pattern_remove_bg = true;
                }
                if (item.source && item.source.material_combo) {
                    srcPayload.material_combo = item.source.material_combo;
                }
                items.push({
                    rank: rank,
                    url: item.url,
                    src: srcPayload
                });
            });
        });
        items.sort(function (a, b) { return a.rank - b.rank; });
        items = items.slice(0, MAX_REF_IMAGES_TOTAL);
        return {
            referenceImages: items.map(function (it) { return it.url; }),
            referenceSources: items.map(function (it) { return it.src; })
        };
    }

    function getActiveRefSourcesList() {
        return collectReferencePayload().referenceSources;
    }

    function updateMultiVendorRefWarning() {
        var $el = $('#refMultiVendorWarning');
        if (!$el.length) return;
        var byId = {};
        getActiveRefSourcesList().forEach(function (s) {
            if (s && s.manufacturer_id) {
                byId[s.manufacturer_id] = (s.manufacturer_name || '').trim() || (tr('customProduct.vendorFallback', '廠商'));
            }
        });
        var keys = Object.keys(byId);
        if (keys.length <= 1) {
            $el.addClass('d-none').empty();
            return;
        }
        var names = keys.map(function (k) { return byId[k]; }).join('、');
        var tpl = tr('customProduct.multiVendorWarning', '已混用多家廠商（{names}），下單前請確認。');
        $el.removeClass('d-none').text(tpl.replace('{names}', names));
        updateVendorPickerMultiVendorHint();
    }

    var refSlotFilePickerEl = null;
    var refSlotFilePickerTarget = null;

    function ensureRefSlotFilePicker() {
        if (refSlotFilePickerEl) return refSlotFilePickerEl;
        var el = document.createElement('input');
        el.type = 'file';
        el.accept = 'image/*';
        el.className = 'ref-intent-file-picker-root';
        el.setAttribute('aria-hidden', 'true');
        el.tabIndex = -1;
        el.addEventListener('change', function () {
            var slotKey = refSlotFilePickerTarget;
            refSlotFilePickerTarget = null;
            var f = el.files && el.files[0];
            el.value = '';
            if (slotKey && f) readFileIntoRefSlot(slotKey, f);
        });
        document.body.appendChild(el);
        refSlotFilePickerEl = el;
        return el;
    }

    function openRefSlotFilePicker(slotKey) {
        if (!slotKey || !getRefSlotDef(slotKey)) return;
        refSlotFilePickerTarget = slotKey;
        ensureRefSlotFilePicker().click();
    }

    function readFileIntoRefSlot(slotKey, file) {
        if (!file || !getRefSlotDef(slotKey)) return;
        if (!canAddMoreRefImages(slotKey, 1)) {
            alert(refSlotsFullMessage());
            return;
        }
        var reader = new FileReader();
        reader.onload = function () {
            var def = getRefSlotDef(slotKey);
            var uploadSrc = { asset_kind: def.assetKind };
            if (def.patternIntent) uploadSrc.pattern_intent = def.patternIntent;
            if (addRefImageToSlot(slotKey, reader.result, uploadSrc)) {
                refIntentActiveTab = slotKey;
                renderIntentSlots();
            }
        };
        reader.onerror = function () { alert(tr('customProduct.loadFailed', '讀取圖片失敗')); };
        reader.readAsDataURL(file);
    }

    function renderRefIntentPanel(def) {
        var g = refSlots[def.key];
        var items = (g && g.items) ? g.items : [];
        var canAdd = canAddMoreRefImages(def.key, 1);
        var slotKey = def.key;
        var $panel = $('<div class="ref-intent-panel"></div>').attr('data-ref-panel', slotKey);
        
        // 在原本「幾何結構與尺寸」的位置插入標籤
        if (def.key === 'prototype') {
            var metaForBadges = getPrototypeMetaForBadges();
            var anchor = metaForBadges.anchor;
            var $metaBadges = $('<div class="d-flex flex-wrap gap-1 mb-2"></div>');
            var levelSet = {};
            (metaForBadges.levels || []).forEach(function (k) { levelSet[k] = true; });
            CUSTOMIZATION_LEVEL_DEFS.forEach(function (levelDef) {
                var label = customizationLevelLabel(levelDef.key);
                var hasLevel = !!levelSet[levelDef.key];
                var className = hasLevel
                    ? 'badge vendor-custom-badge vendor-custom-badge--supported me-1 mb-1'
                    : 'badge vendor-custom-badge vendor-custom-badge--unsupported me-1 mb-1';
                $metaBadges.append($('<span></span>').attr('class', className).css('font-size', '.7rem').text(label));
            });
            var caps = metaForBadges.caps || [];
            if (caps.length > 0) {
                var capLimit = 3;
                caps.slice(0, capLimit).forEach(function (c) {
                    var name = c.name || c.key || '';
                    $metaBadges.append($('<span></span>')
                        .attr('class', 'badge bg-secondary-subtle text-secondary border me-1 mb-1')
                        .css('font-size', '.7rem')
                        .text(name));
                });
                if (caps.length > capLimit) {
                    $metaBadges.append($('<span></span>')
                        .attr('class', 'badge bg-secondary-subtle text-secondary border mb-1')
                        .css('font-size', '.7rem')
                        .text('+' + (caps.length - capLimit)));
                }
            }
            $panel.append($metaBadges);
            if (anchor) {
                var anchorId = anchor && anchor.vendor_asset_id ? String(anchor.vendor_asset_id).trim() : '';
                if (anchorId) {
                    var returnTo = encodeURIComponent('/custom-product.html?tab=product-design');
                    var treeUrl = '/product-tree.html?prototype_asset_id=' + encodeURIComponent(anchorId) + '&return_to=' + returnTo;
                    var treeTpl = tr('customProduct.openMatchGuide', '看此款式的可搭配');
                    $panel.append($('<p class="mb-2"><a href="' + treeUrl + '" class="small"></a></p>')
                        .find('a').text(treeTpl));
                }
            }
        }
        // 材料/配件的廢話提示已刪除，直接顯示標籤
        var $thumbs = $('<div class="ref-intent-thumbs"></div>');
        items.forEach(function (item, ii) {
            var capText = refIntentThumbCaption(item, ii);
            var $cell = $('<div class="ref-intent-thumb-cell"></div>');
            var $thumb = $('<div class="ref-intent-thumb"></div>');
            $thumb.append($('<img alt="">').attr('src', item.url).attr('title', capText));
            $thumb.append($('<button type="button" class="ref-intent-clear" aria-label="' + escapeHtmlText(tr('customProduct.refThumbRemoveAria', '移除')) + '">×</button>').on('click', function (e) {
                e.stopPropagation();
                removeRefImageFromSlot(slotKey, ii);
                renderIntentSlots();
            }));
            $thumb.on('click', function (e) {
                if ($(e.target).closest('.ref-intent-clear').length) return;
                openRefImagePreviewModal(slotKey, ii);
            });
            $cell.append($thumb);
            var applyMode = slotKey === 'pattern_print'
                ? normalizePatternApplyMode(item.pattern_apply_mode, item.pattern_remove_bg)
                : null;
            var capSuffix = applyMode && applyMode !== 'original'
                ? (' · ' + patternApplyModeLabel(applyMode))
                : '';
            $cell.append($('<div class="ref-intent-thumb-caption"></div>').text(capText + capSuffix).attr('title', capText + capSuffix));
            if (slotKey === 'pattern_print') {
                var $modeWrap = $('<div class="ref-pattern-apply-mode"></div>');
                var $sel = $('<select class="form-select form-select-sm ref-pattern-apply-mode-input"></select>')
                    .attr('data-ref-slot', slotKey)
                    .attr('data-ref-index', String(ii));
                PATTERN_APPLY_MODES.forEach(function (mode) {
                    $sel.append($('<option></option>').attr('value', mode).text(patternApplyModeLabel(mode)));
                });
                $sel.val(applyMode || 'original');
                $sel.on('click mousedown', function (e) { e.stopPropagation(); });
                $sel.on('change', function () {
                    if (refSlots.pattern_print && refSlots.pattern_print.items[ii]) {
                        refSlots.pattern_print.items[ii].pattern_apply_mode = normalizePatternApplyMode($(this).val(), false);
                    }
                    renderIntentSlots();
                });
                $modeWrap.append($sel);
                $cell.append($modeWrap);
            }
            var notePh = slotKey === 'pattern_print'
                ? tr('customProduct.refPatternPrintNotePh', '此圖補充，例：印於正面中央')
                : (slotKey === 'pattern_style'
                    ? tr('customProduct.refPatternStyleNotePh', '此圖補充，例：偏復古手繪')
                    : tr('customProduct.refThumbNotePh', '此圖補充，例：裝在左側'));
            var $note = $('<input type="text" class="form-control form-control-sm ref-thumb-note">')
                .attr('data-ref-slot', slotKey)
                .attr('data-ref-index', String(ii))
                .attr('placeholder', notePh)
                .val((item.note || '').trim());
            $note.on('click mousedown', function (e) { e.stopPropagation(); });
            $cell.append($note);
            $thumbs.append($cell);
        });
        if (canAdd) {
            var addLabel = tr('customProduct.refSlotUpload', '上傳');
            var $add = $('<button type="button" class="ref-intent-thumb ref-intent-thumb-add"></button>')
                .attr('aria-label', addLabel)
                .attr('title', addLabel);
            $add.append($('<span class="ref-intent-empty"><i class="fas fa-plus" aria-hidden="true"></i></span>'));
            $add.on('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                openRefSlotFilePicker(slotKey);
            });
            $thumbs.append($add);
        }
        $panel.append($thumbs);
        var $actions = $('<div class="ref-intent-actions"></div>');
        var $pickEl = $('<a class="btn btn-sm ref-intent-btn ref-intent-btn--lib" href="#"></a>')
            .text(tr('customProduct.refSlotPickVendor', '廠商版型'))
            .on('click', function (e) {
                e.preventDefault();
                navigateRefSlotVendorPick(slotKey);
            });
        $actions.append($pickEl);
        $actions.append($('<a class="btn btn-sm ref-intent-btn ref-intent-btn--lib" href="#"></a>')
            .text(tr('customProduct.refSlotPickOfficial', '官方版型'))
            .on('click', function (e) {
                e.preventDefault();
                navigateRefSlotOfficialPick(slotKey);
            }));
        $actions.append($('<button type="button" class="btn btn-sm ref-intent-btn ref-intent-btn--lib"></button>')
            .text(tr('customProduct.refSlotPickDigitalAssets', '我的資產庫'))
            .on('click', function (e) {
                e.preventDefault();
                openAssetPickerModalForRefSlot(slotKey);
            }));
        if (slotKey === 'material') {
            $actions.append($('<a class="btn btn-sm ref-intent-btn ref-intent-btn--lib" href="/client/material-dual-color.html?return=design"></a>')
                .text(tr('nav.materialCombination', '材料組合')));
        }
        if (slotKey === 'pattern_print') {
            $actions.append($('<a class="btn btn-sm ref-intent-btn ref-intent-btn--lib" href="/client/print-asset.html"></a>')
                .text(tr('nav.printAsset', '印花')));
        }
        if (items.length) {
            $actions.append($('<button type="button" class="btn btn-sm ref-intent-btn ref-intent-btn--up"></button>')
                .text(tr('customProduct.refSlotClearAll', '清空'))
                .on('click', function (e) {
                    e.preventDefault();
                    if (window.confirm(tr('customProduct.refSlotClearAllConfirm', '清除此類別所有參考圖？'))) {
                        clearRefSlot(slotKey);
                        renderIntentSlots();
                    }
                }));
        }
        $panel.append($actions);
        var $addonWrap = $('<details class="ref-intent-addon-details"></details>');
        $addonWrap.append($('<summary class="ref-intent-addon-summary"></summary>')
            .attr('data-i18n', 'customProduct.refSlotAddonSummary')
            .text(tr('customProduct.refSlotAddonSummary', '此類補充說明（選填）')));
        $addonWrap.append($('<input type="text" class="form-control form-control-sm ref-slot-addon">')
            .attr('data-ref-slot', slotKey)
            .attr('data-i18n-placeholder', def.addonPhKey)
            .attr('placeholder', tr(def.addonPhKey, def.addonPhFb))
            .val((g && g.addon) || ''));
        if (((g && g.addon) || '').trim()) $addonWrap.prop('open', true);
        $panel.append($addonWrap);
        return $panel;
    }

    function renderIntentSlots() {
        var $root = $('#refIntentSlots');
        if (!$root.length) return;
        syncRefSlotsFromDom();
        ensureRefIntentActiveTab();
        $root.empty();
        var total = countTotalRefImages();
        var activeDef = getRefSlotDef(refIntentActiveTab);
        if (!activeDef) activeDef = REF_INTENT_SLOTS[0];

        var $wrap = $('<div class="ref-intent-tabs-wrap"></div>');
        var $navRow = $('<div class="ref-intent-tabs-nav"></div>');
        var $scroll = $('<div class="ref-intent-tabs-scroll" role="tablist"></div>')
            .attr('aria-label', tr('customProduct.refIntentTabsAria', '參考圖類別'));
        var vendorLock = hasVendorPrototypeLock();
        REF_INTENT_SLOTS.forEach(function (def) {
            var n = countSlotRefImages(def.key);
            var isActive = def.key === activeDef.key;
            var scopeOn = isRefTabScopeHighlighted(def.key);
            var tabSupported = isRefSlotSupportedByPrototypeLock(def.key);
            var $btn = $('<button type="button" class="ref-intent-tab-btn" role="tab"></button>')
                .attr('data-ref-tab', def.key)
                .attr('aria-selected', isActive ? 'true' : 'false')
                .toggleClass('active', isActive);
            if (def.key === 'prototype') {
                $btn.toggleClass('ref-intent-tab-btn--anchor', vendorLock);
                $btn.toggleClass('ref-intent-tab-btn--scope-off', !vendorLock && !isActive);
            } else {
                $btn.toggleClass('ref-intent-tab-btn--scope-on', vendorLock && scopeOn && !isActive);
                $btn.toggleClass('ref-intent-tab-btn--scope-off', vendorLock && !tabSupported && !isActive);
            }
            var tabText = refIntentTabLabel(def);
            $btn.attr('title', tr(def.titleKey, def.titleFb));
            $btn.append($('<span class="ref-intent-tab-label"></span>').attr('data-i18n', def.tabKey).text(tabText));
            var $badge = $('<span class="ref-intent-tab-badge"></span>').text(n ? String(n) : '');
            if (!n) $badge.addClass('d-none');
            $btn.append($badge);
            if (shouldShowRefTabScopeWarn(def.key)) {
                var tabWarnMsg = getUnsupportedRefSlotWarningText(def.key,
                    refSlotHasCustomizationContent(def.key) ? 'active' : 'muted');
                if (tabWarnMsg) $btn.append(createRefScopeWarnBtn(tabWarnMsg));
            }
            $btn.on('click', function (e) {
                e.preventDefault();
                if ($(e.target).closest('.ref-scope-warn-btn').length) return;
                setRefIntentActiveTab(def.key);
            });
            $scroll.append($btn);
        });
        $navRow.append($scroll);
        $navRow.append($('<span class="ref-intent-total-pill" id="refIntentTabTotal"></span>')
            .text(tf('customProduct.refIntentTotalPill', '{n} / {max}', {
                n: total ? String(total) : '0',
                max: String(MAX_REF_IMAGES_TOTAL)
            })));
        $wrap.append($navRow);
        $wrap.append(renderRefIntentPanel(activeDef));
        $root.append($wrap);

        if (window.i18n && typeof window.i18n.applyPage === 'function') window.i18n.applyPage();
        updateMultiVendorRefWarning();
        if (hasVendorPrototypeLock() && !prototypeLinkSummary.loaded && !prototypeLinkSummaryLoading) {
            refreshPrototypeLinkSummary(function () { renderIntentSlots(); });
        }
        if (typeof updateGeneratePointsDisplay === 'function') updateGeneratePointsDisplay();
    }
    window.__renderIntentSlots = renderIntentSlots;
    window.__countTotalRefImages = countTotalRefImages;
    window.__countRefImagesBySlot = function () {
        return REF_INTENT_SLOTS.map(function (def) {
            return {
                key: def.key,
                n: countSlotRefImages(def.key),
                label: refIntentTabLabel(def)
            };
        }).filter(function (x) { return x.n > 0; });
    };

    function customizationLevelLabel(key) {
        for (var i = 0; i < CUSTOMIZATION_LEVEL_DEFS.length; i++) {
            if (CUSTOMIZATION_LEVEL_DEFS[i].key === key) {
                return tr(CUSTOMIZATION_LEVEL_DEFS[i].labelKey, CUSTOMIZATION_LEVEL_DEFS[i].fb);
            }
        }
        return key;
    }

    function buildPrototypeCustomizationBadgesHtml(item) {
        var levels = parseCustomizationLevelsClient(item.customization_levels);
        if (!levels.length) return '';
        var levelSet = {};
        levels.forEach(function (k) { levelSet[k] = true; });
        var html = '<div class="vendor-custom-badges d-flex flex-wrap gap-1 mb-0">';
        var n = 0;
        CUSTOMIZATION_LEVEL_DEFS.forEach(function (def) {
            if (!levelSet[def.key]) return;
            n++;
            var lbl = customizationLevelLabel(def.key).replace(/</g, '&lt;').replace(/>/g, '&gt;');
            var title = tr('customProduct.vendorCustomBadgeSupportedTitle', '廠商在此數位原型已開放此訂製');
            html += '<span class="badge vendor-custom-badge vendor-custom-badge--supported" title="' +
                title.replace(/"/g, '&quot;') + '">' + lbl + '</span>';
        });
        html += '</div>';
        return n ? html : '';
    }

    function buildPrototypeScopeInlineHtml(item) {
        var badges = buildPrototypeCustomizationBadgesHtml(item);
        if (!badges) return '';
        // 直接返回標籤，不要廢話標題
        return '<div class="prototype-scope-inline">' + badges.replace('class="vendor-custom-badges', 'class="vendor-custom-badges prototype-scope-inline-badges') + '</div>';
    }

    function appendPrototypeScopeInline($parent, item) {
        var html = buildPrototypeScopeInlineHtml(item);
        if (!html || !$parent || !$parent.length) return false;
        $parent.append($(html));
        return true;
    }

    function updateVendorPickerPrototypeLockHint() {
        var $hint = $('#vendorAssetsPickerPrototypeLockHint');
        if (!$hint.length) return;
        var slot = null;
        try { slot = window.__refImportTargetSlot; } catch (e) { slot = null; }
        if (slot !== 'prototype') {
            $hint.addClass('d-none').empty();
            return;
        }
        var lock = getPrototypeLockVendorAssetId();
        if (!lock) {
            $hint.addClass('d-none').empty();
            return;
        }
        var anchor = getPrototypeAnchorSource();
        var title = anchor && anchor.title ? String(anchor.title).trim() : '';
        var tpl = tr('customProduct.vendorPickerPrototypeLockHint',
            '已鎖定原型「{title}」，僅可再加入同一數位原型的其他角度。若要換原型，請先清空設計頁的「原型」類別。');
        $hint.removeClass('d-none').text(tpl.replace('{title}', title || '—'));
    }

    function updateVendorPickerLinkedLegend() {
        var $legend = $('#vendorAssetsPickerLinkedLegend');
        if (!$legend.length) return;
        var pickerKind = ($('#vendorAssetsAssetKind').val() || '').trim();
        if (!hasVendorPrototypeLock() || (pickerKind !== 'material' && pickerKind !== 'part')) {
            $legend.addClass('d-none').empty();
            return;
        }
        var anchor = getPrototypeAnchorSource();
        var title = anchor && anchor.title ? String(anchor.title).trim() : '';
        var tpl = tr('customProduct.vendorPickerLinkedLegend',
            '與主產品「{title}」有關聯的素材會以品牌色標示並排前；其餘仍可選用。');
        $legend.removeClass('d-none').text(tpl.replace('{title}', title || '—'));
    }

    function applyPrototypeLockToVendorPickerCards($list) {
        var slot = null;
        try { slot = window.__refImportTargetSlot; } catch (e) { slot = null; }
        if (slot !== 'prototype') {
            $list.find('.vendor-asset-card').removeClass('vendor-asset-card--prototype-locked-out');
            return;
        }
        var lock = getPrototypeLockVendorAssetId();
        if (!lock) {
            $list.find('.vendor-asset-card').removeClass('vendor-asset-card--prototype-locked-out');
            return;
        }
        $list.find('.vendor-asset-card').each(function () {
            var $c = $(this);
            var id = ($c.attr('data-vendor-asset-id') || '').trim();
            var kind = ($c.attr('data-asset-kind') || '').trim();
            $c.toggleClass('vendor-asset-card--prototype-locked-out', kind !== 'prototype' || id !== lock);
        });
    }

    /** 舊 modal 已停用：一律導向頂部「廠商版型」Tab（與參考槽按鈕相同） */
    function openCategoryVendorPicker(slotKey) {
        if (slotKey && getRefSlotDef(slotKey)) refIntentActiveTab = slotKey;
        setVendorStylesBrowseMode('vendor');
        navigateToVendorStylesTab();
    }
    function openVendorPickerForRefSlot(slotKey) {
        openCategoryVendorPicker(slotKey);
    }
    window.openVendorPickerForRefSlot = openVendorPickerForRefSlot;

    function showGeneratedResult() {
        $('#generatedImagePlaceholder').hide();
        $('#generatedImagePreviewWrap').addClass('has-result');
    }
    function buildGenerateSuccessPreviewHtml(imgSrc, debugFlux) {
        var previewHtml = '';
        if (imgSrc) {
            previewHtml += '<div class="mb-2"><img src="' + String(imgSrc).replace(/"/g, '&quot;') + '" alt="' + escapeHtmlText(tr('customProduct.generatedPreviewAlt', '生成設計稿')) + '" class="rounded js-preview-enlarge" style="max-width:100%;height:auto;display:block;cursor:pointer;" title="' + tr('customProduct.clickToEnlarge', '點擊放大').replace(/"/g, '&quot;') + '" /></div>';
        }
        var nextStepText = tr('customProduct.designNextStepHint', '建議：可到「我的數位資產」查看，或到「圖庫找廠商」找廠商訂製');
        previewHtml += '<p class="text-success small mb-2"><i class="fas fa-check-circle me-1"></i>' + tr('customProduct.genSavedPersistHint', '已生成並儲存，重整後仍會保留在右側歷史') + '</p>' +
            '<p class="small text-muted mb-2">' + nextStepText + '</p>' +
            '<a href="/client/my-custom-products.html" class="btn btn-sm btn-outline-secondary me-1"><i class="bi bi-box-seam me-1"></i>' + tr('nav.myCustomProducts', '我的數位資產') + '</a> ' +
            '<a href="/custom/gallery.html" class="btn btn-sm btn-outline-primary me-1"><i class="bi bi-search me-1"></i>' + tr('nav.galleryFindVendor', '圖庫找廠商') + '</a> ' +
            '<button type="button" class="btn btn-sm btn-outline-primary" onclick="$(\'#generateImageBtn\').click()"><i class="fas fa-redo me-1"></i>' + tr('customProduct.regenerate', '重新生成') + '</button>';
        previewHtml += buildFluxStaffDebugPreviewHtml(debugFlux);
        return previewHtml;
    }
    function refreshGeneratedPreviewOnLocale() {
        var st = window.__generatePreviewState;
        if (!st || !st.kind) return;
        var $preview = $('#generatedImagePreview');
        if (!$preview.length) return;
        if (st.kind === 'success' && st.imgSrc) {
            $preview.html(buildGenerateSuccessPreviewHtml(st.imgSrc, st.debugFlux));
        } else if (st.kind === '402') {
            var insuffMsg = tr('customProduct.insufficientCreditsDefault', '點數不足，無法生圖');
            $preview.html(
                '<div class="alert alert-warning">' +
                '<h6><i class="fas fa-coins me-2"></i>' + tr('customProduct.insufficientCreditsTitle', '點數不足') + '</h6>' +
                '<p class="mb-2">' + escapeHtmlText(insuffMsg) + '</p>' +
                '<a href="/credits.html" class="btn btn-sm btn-warning me-2"><i class="fas fa-plus me-1"></i>' + tr('customProduct.buyCredits', '購買點數') + '</a>' +
                '<a href="/subscription-plans.html" class="btn btn-sm btn-outline-secondary"><i class="fas fa-crown me-1"></i>' + tr('customProduct.upgradePlan', '升級方案') + '</a>' +
                '</div>'
            );
        } else if (st.kind === 'fail') {
            var failErr = st.error || tr('customProduct.unknownError', '未知錯誤');
            var failHtml =
                '<div class="alert alert-danger">' +
                '<h6><i class="fas fa-exclamation-triangle me-2"></i>' + tr('customProduct.genFailedTitle', '生成失敗') + '</h6>' +
                '<p class="mb-2">' + escapeHtmlText(failErr) + '</p>' +
                (st.details ? '<p class="small text-muted mb-2">' + escapeHtmlText(String(st.details)) + '</p>' : '') +
                '<button type="button" class="btn btn-sm btn-danger" onclick="$(\'#generateImageBtn\').click()">' +
                '<i class="fas fa-redo me-1"></i>' + tr('customProduct.retry', '重試') +
                '</button></div>';
            failHtml += buildFluxStaffDebugPreviewHtml(st.debugFlux);
            $preview.html(failHtml);
        } else if (st.kind === 'network') {
            var title = st.isHtmlResponse ? tr('customProduct.apiBadResponseTitle', 'API 未正確回應') : tr('customProduct.networkFailTitle', '網路連線失敗');
            var msg = st.isHtmlResponse
                ? tr('customProduct.apiBadResponseBodyShort', '伺服器回傳了網頁而非資料，請確認後端服務已啟動且網址正確。')
                : tr('customProduct.networkFailBody', '請檢查網路連線或稍後再試');
            $preview.html(
                '<div class="alert alert-warning">' +
                '<h6><i class="fas fa-' + (st.isHtmlResponse ? 'server' : 'wifi') + ' me-2"></i>' + title + '</h6>' +
                '<p class="mb-2">' + msg + '</p>' +
                '<button type="button" class="btn btn-sm btn-warning" onclick="$(\'#generateImageBtn\').click()">' +
                '<i class="fas fa-redo me-1"></i>' + tr('customProduct.retry', '重試') +
                '</button></div>'
            );
        }
    }
    function refreshPastGalleryChromeOnLocale() {
        var $wrap = $('#pastGeneratedGallery');
        if ($wrap.length) {
            $wrap.find('.past-gallery-title').text(getGalleryTitle(galleryOwnerDisplay || ''));
        }
        if (typeof syncPastGalleryTabLabels === 'function') syncPastGalleryTabLabels();
        $wrap.find('.past-item-wrap').each(function () {
            var $w = $(this);
            var seed = ($w.attr('data-seed') || '').trim();
            var prompt = ($w.attr('data-prompt') || '').trim();
            var productId = ($w.attr('data-product-id') || '').trim();
            var $cap = $w.find('.past-item-caption');
            if (!$cap.length) return;
            if (productId) return;
            var caption = (prompt ? prompt.substring(0, 120) : tr('customProduct.thisGeneration', '本次生成')) + gallerySeedSuffix(seed);
            var tip = (prompt ? prompt.replace(/"/g, '&quot;').replace(/</g, '&lt;').substring(0, 200) : '') || tr('customProduct.thisGenerationZoom', '本次生成（點擊放大）');
            tip += gallerySeedSuffix(seed);
            $cap.text(caption).attr('title', tip);
            $w.find('a.past-item').attr('title', tip);
        });
        $wrap.find('.js-reload-history').each(function () {
            $(this).text(tr('customProduct.reload', '重新載入'));
        });
        if (galleryActiveTab === 'designs' && $wrap.find('.past-item-wrap[data-product-id]').length) {
            try { refreshPastGeneratedGallery(undefined, { force: true }); } catch (e) { console.warn(e); }
        }
    }
    function refreshPastItemModalOnLocale() {
        var modalEl = document.getElementById('pastItemModal');
        if (!modalEl || !modalEl.classList.contains('show')) return;
        var $modal = $('#pastItemModal');
        var refList = $modal.data('pastModalRefSources');
        if (Array.isArray(refList)) applyPastItemModalRefSources(refList);
        if (!$('#pastItemModalShowSection').hasClass('d-none')) {
            if ($('#pastItemModalShowOnHomepage').prop('disabled')) {
                $('#pastItemModalShowOnHomepageHint').text(tr('customProduct.freeUserShowHint', '免費用戶預設展示在首頁，無法取消')).css('color', '');
            } else {
                $('#pastItemModalShowOnHomepageHint').text(tr('customProduct.paidUserShowHint', '付費會員可取消勾選；未勾選的設計稿不會出現在首頁媒體牆')).css('color', '');
            }
        }
        var owner = $modal.data('pastModalOwnerDisplay');
        if (owner === '') {
            $('#pastItemModalOwner').text(tf('customProduct.pastOwnerGenerationWrap', '（{label}）', { label: tr('customProduct.thisGeneration', '本次生成') }));
        } else if (owner === '__this_generation__') {
            $('#pastItemModalOwner').text(tr('customProduct.thisGeneration', '本次生成'));
        }
    }

    function peekGuideSessionPending() {
        try {
            return !!(sessionStorage.getItem('matchdo.guidePrototypeRefs') ||
                sessionStorage.getItem('matchdo.guideLinkedAssetRefs') ||
                sessionStorage.getItem('matchdo.guideLinkedAssetIds'));
        } catch (e) {
            return false;
        }
    }

    function normalizeGuideLinkedRefs(parsed) {
        if (!Array.isArray(parsed)) return [];
        return parsed.map(function (entry) {
            if (entry && typeof entry === 'object' && entry.id) return entry;
            return { id: String(entry || '') };
        }).filter(function (r) { return r.id; });
    }

    function consumeGuideSessionFromStorage() {
        var session = { protoRefs: [], linkedRefs: [] };
        try {
            var protoRaw = sessionStorage.getItem('matchdo.guidePrototypeRefs');
            if (protoRaw) {
                session.protoRefs = JSON.parse(protoRaw);
                sessionStorage.removeItem('matchdo.guidePrototypeRefs');
            }
            sessionStorage.removeItem('matchdo.guidePrototypeRef');
            var linkedRaw = sessionStorage.getItem('matchdo.guideLinkedAssetRefs') ||
                sessionStorage.getItem('matchdo.guideLinkedAssetIds');
            if (linkedRaw) {
                session.linkedRefs = normalizeGuideLinkedRefs(JSON.parse(linkedRaw));
                sessionStorage.removeItem('matchdo.guideLinkedAssetRefs');
                sessionStorage.removeItem('matchdo.guideLinkedAssetIds');
            }
        } catch (e) {}
        if (!Array.isArray(session.protoRefs)) session.protoRefs = [];
        session.protoRefs = session.protoRefs.filter(function (r) { return r && r.image_url; });
        return session;
    }

    function guideLinkedRefSlotKey(ref, assetNode) {
        var kind = String((assetNode && assetNode.asset_kind) || (ref && ref.asset_kind) || '').toLowerCase();
        if (kind === 'material') return 'material';
        if (kind === 'part') return 'part';
        return null;
    }

    function applyGuideLinkedRefsToSlots(refs, treeData) {
        if (!refs || !refs.length || !treeData) return Promise.resolve();
        var linked = treeData.linked_assets || [];
        var byId = {};
        linked.forEach(function (a) {
            if (!a || a.id == null || a.id === '') return;
            byId[a.id] = a;
            byId[String(a.id)] = a;
        });
        var proto = treeData.prototype || {};
        var slotsToClear = {};
        refs.forEach(function (ref) {
            var a = (ref && ref.id != null) ? (byId[ref.id] || byId[String(ref.id)]) : null;
            var slotKey = guideLinkedRefSlotKey(ref, a);
            if (slotKey) slotsToClear[slotKey] = true;
        });
        Object.keys(slotsToClear).forEach(function (slotKey) { clearRefSlot(slotKey); });
        var chain = Promise.resolve();
        refs.forEach(function (ref) {
            var a = (ref && ref.id != null) ? (byId[ref.id] || byId[String(ref.id)]) : null;
            var slotKey = guideLinkedRefSlotKey(ref, a);
            if (!slotKey) return;
            var imgUrl = (ref.image_url || (a && a.image_url) || '').trim();
            if (!imgUrl || !canAddMoreRefImages(slotKey, 1)) return;
            var refTitle = ((a && a.title) || ref.title || ref.id || '').trim();
            var variantLabel = (ref.label || '').trim();
            if (variantLabel) refTitle = refTitle ? (refTitle + ' · ' + variantLabel) : variantLabel;
            var assetKind = (a && a.asset_kind) || ref.asset_kind || slotKey;
            var assetId = (a && a.id) || ref.id;
            chain = chain.then(function (slotKey, imgUrl, refTitle, assetKind, assetId, variantLabel) {
                return function () {
                    return fetchUrlAsDataUrl(imgUrl).catch(function () { return null; }).then(function (dataUrl) {
                        if (!dataUrl) return;
                        addRefImageToSlot(slotKey, dataUrl, {
                            vendor_asset_id: assetId,
                            manufacturer_id: proto.manufacturer_id,
                            manufacturer_name: proto.manufacturer_name,
                            title: refTitle,
                            image_url: imgUrl,
                            asset_kind: assetKind,
                            gallery_label: variantLabel || undefined
                        });
                    });
                };
            }(slotKey, imgUrl, refTitle, assetKind, assetId, variantLabel));
        });
        return chain;
    }

    function applyGuidePrototypeRefsToSlot(protoRefs, p) {
        if (!protoRefs || !protoRefs.length || !p) return Promise.resolve();
        clearRefSlot('prototype');
        setPrototypeAnchorMetaFromNode(p);
        var chain = Promise.resolve();
        protoRefs.forEach(function (ref) {
            var imgUrl = (ref.image_url || '').trim();
            if (!imgUrl || !canAddMoreRefImages('prototype', 1)) return;
            chain = chain.then(function () {
                return fetchUrlAsDataUrl(imgUrl).catch(function () { return null; }).then(function (dataUrl) {
                    if (!dataUrl) return;
                    var variantLabel = (ref.label || '').trim();
                    var refTitle = (p.title || '').trim();
                    if (variantLabel) refTitle = refTitle ? (refTitle + ' · ' + variantLabel) : variantLabel;
                    addRefImageToSlot('prototype', dataUrl, {
                        vendor_asset_id: p.id,
                        manufacturer_id: p.manufacturer_id || ref.manufacturer_id,
                        manufacturer_name: p.manufacturer_name,
                        title: refTitle || p.title,
                        image_url: imgUrl,
                        asset_kind: 'prototype',
                        gallery_label: variantLabel || undefined,
                        customization_levels: p.customization_levels || [],
                        capabilities: p.capabilities || [],
                        link_group: (typeof MatchdoImageLinkGroups !== 'undefined')
                            ? MatchdoImageLinkGroups.linkGroupForUrl(prototypeImageItemsFromNode(p), imgUrl)
                            : ''
                    });
                });
            });
        });
        return chain.then(function () {
            if (p.manufacturer_id && !refVendorMfrId) {
                refVendorMfrId = p.manufacturer_id;
                if (p.manufacturer_name) refVendorName = p.manufacturer_name;
            }
        });
    }

    function applyGuideSessionBundle(treeData, session) {
        session = session || consumeGuideSessionFromStorage();
        var p = treeData && treeData.prototype;
        if (!p) return Promise.resolve();
        var chain = Promise.resolve();
        if (session.protoRefs.length) {
            chain = chain.then(function () { return applyGuidePrototypeRefsToSlot(session.protoRefs, p); });
        }
        if (session.linkedRefs.length) {
            chain = chain.then(function () { return applyGuideLinkedRefsToSlots(session.linkedRefs, treeData); });
        }
        return chain;
    }

    function applyPrototypeCoverFromLinkTreeNode(p) {
        var imgUrl = (p && p.image_url || '').trim();
        if (!p || !imgUrl) return Promise.resolve();
        return fetchUrlAsDataUrl(imgUrl).catch(function () { return null; }).then(function (dataUrl) {
            if (!dataUrl) return;
            clearRefSlot('prototype');
            setPrototypeAnchorMetaFromNode(p);
            addRefImageToSlot('prototype', dataUrl, {
                vendor_asset_id: p.id,
                manufacturer_id: p.manufacturer_id,
                manufacturer_name: p.manufacturer_name,
                title: p.title,
                image_url: imgUrl,
                asset_kind: 'prototype'
            });
            if (p.manufacturer_id && !refVendorMfrId) {
                refVendorMfrId = p.manufacturer_id;
                if (p.manufacturer_name) refVendorName = p.manufacturer_name;
            }
        });
    }

    function finishGuideImportToDesignPage() {
        renderIntentSlots();
        refreshPrototypeLinkSummary(function () { renderIntentSlots(); });
        scheduleStripDesignDeepLinkFromUrl();
    }

    function prototypeImageItemsFromNode(p) {
        if (!p) return [];
        if (p.image_items && Array.isArray(p.image_items) && p.image_items.length) {
            return p.image_items.filter(function (it) {
                return isDesignerSelectableImageItem(it);
            });
        }
        var u = (p.image_url || '').trim();
        return u ? [{ url: u, label: '', sort_order: 0, is_cover: true, designer_selectable: true }] : [];
    }

    function applyPrototypeRefsFromLinkTreeNode(p) {
        var allItems = [];
        if (p && p.image_items && Array.isArray(p.image_items) && p.image_items.length) {
            allItems = p.image_items.filter(function (it) { return it && it.url; });
        } else {
            var u0 = p && (p.image_url || '').trim();
            if (u0) allItems = [{ url: u0, label: '', sort_order: 0, is_cover: true, designer_selectable: true }];
        }
        var imageItems = filterSelectableVendorImageItems(allItems);
        if (!imageItems.length) {
            var selectable = allItems.filter(function (it) { return isDesignerSelectableImageItem(it); });
            if (selectable.length) imageItems = selectable;
        }
        if (!imageItems.length) return Promise.resolve();
        var baseMeta = {
            vendor_asset_id: p.id,
            manufacturer_id: p.manufacturer_id,
            manufacturer_name: p.manufacturer_name || '',
            title: p.title || '',
            image_url: imageItems[0].url,
            asset_kind: 'prototype',
            category_key: (p.category_key || '').trim() || null,
            subcategory_key: (p.subcategory_key || '').trim() || null,
            customization_levels: p.customization_levels || [],
            capabilities: p.capabilities || []
        };
        clearRefSlot('prototype');
        setPrototypeAnchorMetaFromNode(p);
        if (p.manufacturer_id && !refVendorMfrId) {
            refVendorMfrId = p.manufacturer_id;
            if (p.manufacturer_name) refVendorName = p.manufacturer_name;
        }
        var cap = vendorImportCapacity('prototype');
        if (cap.maxAdd <= 0) return Promise.resolve();
        if (imageItems.length === 1 && allItems.length === 1) {
            var it0 = imageItems[0];
            return fetchUrlAsDataUrl(it0.url).catch(function () { return null; }).then(function (dataUrl) {
                if (!dataUrl) return;
                addRefImageToSlot('prototype', dataUrl, Object.assign({}, baseMeta, {
                    image_label: (it0.label || '').trim(),
                    gallery_label: (it0.label || '').trim() || undefined
                }));
            });
        }
        return Promise.resolve().then(function () {
            openVendorAssetImagePickModal({
                imageItems: allItems,
                maxSelect: Math.min(cap.maxAdd, imageItems.length),
                targetKey: 'prototype',
                baseMeta: baseMeta,
                pickerModalEl: null,
                assetTitle: p.title || ''
            });
        });
    }

    function slotKeyForVendorAssetKind(kind) {
        if (kind === 'material') return 'material';
        if (kind === 'part') return 'part';
        return 'prototype';
    }

    /** 廠商頁素材庫：材料／配件以 vendor_asset_id 帶入對應參考槽 */
    function applyVendorAssetIdFromUrl() {
        if (!urlParams) return;
        if ((urlParams.get('prototype_asset_id') || '').trim()) return;
        var aid = (urlParams.get('vendor_asset_id') || '').trim();
        var mfrId = (urlParams.get('manufacturer_id') || '').trim();
        if (!aid || !mfrId) return;

        fetch('/api/vendor-assets?manufacturer_id=' + encodeURIComponent(mfrId) + '&for_profile=1', { cache: 'no-store' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                var items = (data && data.items) ? data.items : [];
                var item = null;
                for (var i = 0; i < items.length; i++) {
                    if (items[i] && String(items[i].id) === aid) { item = items[i]; break; }
                }
                if (!item) {
                    scheduleStripDesignDeepLinkFromUrl();
                    return;
                }
                var slotKey = slotKeyForVendorAssetKind(item.asset_kind);
                var allImageItems = vendorStyleItemImageItems(item);
                var imageItems = filterSelectableVendorImageItems(allImageItems);
                if (!imageItems.length) {
                    alert(tr('customProduct.prototypeNoSelectableAngles',
                        '此素材沒有可引用的圖片（皆設為僅展示）。'));
                    scheduleStripDesignDeepLinkFromUrl();
                    return;
                }
                var baseMeta = {
                    vendor_asset_id: item.id,
                    manufacturer_id: item.manufacturer_id || mfrId,
                    manufacturer_name: item.manufacturer_name || refVendorName || '',
                    manufacturer_profile_url: item.manufacturer_profile_url || '',
                    category_key: item.category_key || null,
                    subcategory_key: item.subcategory_key || null,
                    asset_kind: item.asset_kind || slotKey,
                    title: item.title || ''
                };
                return ensureCatPickerReady().then(function () {
                    return syncCategorySelectionFromKeys(item.category_key || '', item.subcategory_key || '').then(function () {
                        var cap = vendorImportCapacity(slotKey);
                        var maxPick = Math.max(1, Math.min(imageItems.length, cap.maxAdd));
                        if (allImageItems.length > 1 || imageItems.length > 1) {
                            openVendorAssetImagePickModal({
                                imageItems: allImageItems,
                                maxSelect: maxPick,
                                targetKey: slotKey,
                                baseMeta: baseMeta,
                                pickerModalEl: null,
                                assetTitle: item.title || ''
                            });
                            scheduleStripDesignDeepLinkFromUrl();
                            return;
                        }
                        return fetchUrlAsDataUrl(imageItems[0].url).catch(function () { return null; }).then(function (dataUrl) {
                            if (!dataUrl) {
                                scheduleStripDesignDeepLinkFromUrl();
                                return;
                            }
                            clearRefSlot(slotKey);
                            addRefImageToSlot(slotKey, dataUrl, Object.assign({}, baseMeta, {
                                image_url: imageItems[0].url,
                                image_label: (imageItems[0].label || '').trim(),
                                gallery_label: (imageItems[0].label || '').trim() || undefined
                            }));
                            refIntentActiveTab = slotKey;
                            if (slotKey === 'prototype') {
                                return syncCategoryFromPrototypeAsset(item.id, item.category_key, item.subcategory_key).then(function () {
                                    prototypeLinkSummary.loaded = false;
                                    refreshPrototypeLinkSummary(function () { renderIntentSlots(); });
                                    scheduleStripDesignDeepLinkFromUrl();
                                });
                            }
                            renderIntentSlots();
                            scheduleStripDesignDeepLinkFromUrl();
                        });
                    });
                });
            })
            .catch(function () { scheduleStripDesignDeepLinkFromUrl(); });
    }

    function applyPrototypeAssetIdFromUrl() {
        if (!urlParams) return;
        var pid = (urlParams.get('prototype_asset_id') || '').trim();
        var hasGuideSession = peekGuideSessionPending();
        if (!pid && hasGuideSession) {
            try {
                var protoRaw = sessionStorage.getItem('matchdo.guidePrototypeRefs');
                if (protoRaw) {
                    var protoArr = JSON.parse(protoRaw);
                    if (Array.isArray(protoArr) && protoArr[0] && protoArr[0].id) {
                        pid = String(protoArr[0].id).trim();
                    }
                }
            } catch (e) {}
        }
        if (!pid && !hasGuideSession) return;

        function applyCategoryFromUrlParamsOnly() {
            var mainCat = (urlParams.get('category_key') || '').trim();
            var subCat = (urlParams.get('subcategory_key') || '').trim();
            if (!mainCat) return Promise.resolve();
            return syncCategorySelectionFromKeys(mainCat, subCat);
        }

        // 已帶入同一原型時仍須同步分類（否則卡在 init 時的第一個主分類）
        if (pid && getPrototypeLockVendorAssetId() === pid && !hasGuideSession) {
            ensureCatPickerReady()
                .then(applyCategoryFromUrlParamsOnly)
                .then(function () {
                    if (typeof updateVendorStylesCategorySummary === 'function') updateVendorStylesCategorySummary();
                })
                .then(scheduleStripDesignDeepLinkFromUrl);
            return;
        }

        function applyTreePayload(treeData) {
            var p = treeData.prototype;
            setPrototypeAnchorMetaFromNode(p);
            var mainCat = (p.category_key || (urlParams.get('category_key') || '')).trim();
            var subCat = (p.subcategory_key || (urlParams.get('subcategory_key') || '')).trim();
            var session = consumeGuideSessionFromStorage();
            return ensureCatPickerReady().then(function () {
                return syncCategoryFromPrototypeAsset(p.id, mainCat, subCat).catch(function () {}).then(function () {
                    if (session.protoRefs.length || session.linkedRefs.length) {
                        return applyGuideSessionBundle(treeData, session).then(finishGuideImportToDesignPage);
                    }
                    // 舊版：沒有搭配頁選取時只帶封面，不要跳出多圖挑選視窗
                    return applyPrototypeCoverFromLinkTreeNode(p).then(finishGuideImportToDesignPage);
                });
            });
        }

        if (pid && getPrototypeLockVendorAssetId() === pid && hasGuideSession) {
            fetch('/api/vendor-assets/' + encodeURIComponent(pid) + '/link-tree', { cache: 'no-store' })
                .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
                .then(function (res) {
                    if (!res.ok || !res.data || !res.data.prototype) return;
                    return applyTreePayload(res.data);
                })
                .catch(function () {});
            return;
        }

        if (!pid) return;

        if (urlParams.get('official') === '1' && !hasGuideSession) {
            function applyOfficialFromUrl() {
                var mainCat = (urlParams.get('category_key') || $('#imageCategoryMainSelect').val() || '').trim();
                var subCat = (urlParams.get('subcategory_key') || '').trim();
                if (!mainCat) {
                    return ensureCatPickerReady()
                        .then(applyCategoryFromUrlParamsOnly)
                        .then(scheduleStripDesignDeepLinkFromUrl);
                }
                var fetchUrl = '/api/official-assets?category_key=' + encodeURIComponent(mainCat) + '&limit=500';
                if (subCat) fetchUrl += '&subcategory_key=' + encodeURIComponent(subCat);
                return fetch(fetchUrl, { cache: 'no-store' })
                    .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d || {} }; }); })
                    .then(function (res) {
                        if (!res.ok) {
                            return ensureCatPickerReady()
                                .then(applyCategoryFromUrlParamsOnly)
                                .then(scheduleStripDesignDeepLinkFromUrl);
                        }
                        var items = (res.data.items || []).filter(function (it) { return it && String(it.id) === String(pid); });
                        var item = items[0] || null;
                        if (!item) {
                            return ensureCatPickerReady()
                                .then(applyCategoryFromUrlParamsOnly)
                                .then(scheduleStripDesignDeepLinkFromUrl);
                        }
                        return ensureCatPickerReady().then(function () {
                            return importOfficialStyleFromItem(Object.assign({}, item, { official: true }));
                        }).then(scheduleStripDesignDeepLinkFromUrl);
                    })
                    .catch(function () {
                        return ensureCatPickerReady()
                            .then(applyCategoryFromUrlParamsOnly)
                            .then(scheduleStripDesignDeepLinkFromUrl);
                    });
            }
            applyOfficialFromUrl();
            return;
        }

        fetch('/api/vendor-assets/' + encodeURIComponent(pid) + '/link-tree', { cache: 'no-store' })
            .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
            .then(function (res) {
                if (!res.ok || !res.data || !res.data.prototype) {
                    return ensureCatPickerReady()
                        .then(applyCategoryFromUrlParamsOnly)
                        .then(scheduleStripDesignDeepLinkFromUrl);
                }
                return applyTreePayload(res.data);
            })
            .catch(function () {
                ensureCatPickerReady()
                    .then(applyCategoryFromUrlParamsOnly)
                    .then(scheduleStripDesignDeepLinkFromUrl);
            });
    }

    function initRefIntentUi() {
        renderIntentSlots();
        var redesignUrl = null;
        try { redesignUrl = sessionStorage.getItem('redesignImageUrl'); } catch (e) {}
        if (!redesignUrl && typeof URLSearchParams !== 'undefined') {
            var params = new URLSearchParams(window.location.search);
            redesignUrl = params.get('image_url') || params.get('imageUrl') || '';
            if (redesignUrl) redesignUrl = redesignUrl.trim();
            if (!redesignUrl) redesignUrl = null;
        }
        if (redesignUrl) {
            try { sessionStorage.removeItem('redesignImageUrl'); } catch (e) {}
            clearRefSlot('prototype');
            addRefImageToSlot('prototype', redesignUrl, { asset_kind: 'prototype' });
            renderIntentSlots();
        } else {
            var hasProtoDeepLink = urlParams && (urlParams.get('prototype_asset_id') || '').trim();
            var hasVendorAssetDeepLink = urlParams && (urlParams.get('vendor_asset_id') || '').trim();
            applyPrototypeAssetIdFromUrl();
            applyVendorAssetIdFromUrl();
            if (!hasProtoDeepLink && !hasVendorAssetDeepLink) {
                scheduleStripDesignDeepLinkFromUrl();
            }
            if (!window.__matchdoGuideSessionPageshowWired) {
                window.__matchdoGuideSessionPageshowWired = true;
                window.addEventListener('pageshow', function (ev) {
                    if (!ev.persisted || !peekGuideSessionPending()) return;
                    applyPrototypeAssetIdFromUrl();
                });
            }
        }
        applyDesignDualColorImport().catch(function () {});
    }

    $(function () {
        window.__matchdoFluxStaffDebug = false;
        initDesignShowOnHomepageControl();
        if (window.MatchdoShowOnHomepageControl) {
            window.MatchdoShowOnHomepageControl.init('promoImageShowOnHomepage', 'promoImageShowOnHomepageHint');
        }
        if (window.AuthService && typeof AuthService.isAdmin === 'function') {
            AuthService.isAdmin().then(function (ok) {
                if (ok) window.__matchdoFluxStaffDebug = true;
            }).catch(function () {});
        }
        $('#vendorAssetImagesPickConfirm').on('click', function () {
            var st = vendorAssetPickModalState;
            if (!st) return;
            var selected = [];
            $('#vendorAssetImagesPickGrid input.vendor-asset-pick-check:checked').each(function () {
                var i = parseInt($(this).val(), 10);
                var row = (!isNaN(i) && st.imageItems[i]) ? st.imageItems[i] : null;
                if (row && isDesignerSelectableImageItem(row)) selected.push(row);
            });
            if (!selected.length) {
                alert(tr('customProduct.vendorAssetPickSelectOne', '請至少勾選一張圖片。'));
                return;
            }
            if (selected.length > st.maxSelect) {
                alert(tr('customProduct.vendorAssetPickMaxAlert', '此類參考圖最多還能加 {max} 張。').replace('{max}', String(st.maxSelect)));
                return;
            }
            importVendorAssetImageItems(st.targetKey, selected, st.baseMeta, st.pickerModalEl);
        });
        $('#vendorAssetImagesPickSelectMax').on('click', function () {
            var st = vendorAssetPickModalState;
            if (!st) return;
            var $boxes = $('#vendorAssetImagesPickGrid input.vendor-asset-pick-check:not(:disabled)');
            $boxes.prop('checked', false);
            var n = Math.min(st.maxSelect, $boxes.length);
            for (var i = 0; i < n; i++) $boxes.eq(i).prop('checked', true);
            updateVendorAssetPickModalCount();
        });
        $(document).on('input', '#refIntentSlots .ref-thumb-note', function () {
            syncRefSlotItemNotesFromDom();
        });
        $(document).on('blur', '#refIntentSlots .ref-slot-addon', function () {
            var slotKey = ($(this).attr('data-ref-slot') || '').trim();
            if (!slotKey || !getRefSlotDef(slotKey)) return;
            syncRefSlotsFromDom();
            renderIntentSlots();
        });
        if (window.i18n && window.i18n.ready) {
            window.i18n.ready.then(initRefIntentUi);
        } else {
            initRefIntentUi();
        }
    });

    function resetVendorAssetFilters() {
        $('#vendorAssetsStyleKey').val('');
        $('#vendorAssetsColor').val('');
        $('#vendorAssetsSearch').val('');
        $('#vendorAssetsManufacturerName').val('');
        $('#vendorAssetsManufacturerId').val('');
        hideVendorManufacturerSuggest();
        $('#vendorAssetsServiceArea').val('');
        $('#vendorAssetsAssetKind').val('');
        $('#vendorAssetsCatalogGroup').val('');
        $('#vendorAssetsMoq').val('');
        $('.vendor-customization-filter').removeClass('active').attr('aria-pressed', 'false');
    }

    function parseCustomizationLevelsClient(raw) {
        if (raw == null || raw === '') return [];
        if (Array.isArray(raw)) return raw.slice();
        var t = String(raw).trim();
        if (!t) return [];
        if (t.charAt(0) === '{' && t.charAt(t.length - 1) === '}') {
            var inner = t.slice(1, -1).trim();
            if (!inner) return [];
            return inner.split(',').map(function (s) { return s.trim().replace(/^"|"$/g, ''); }).filter(Boolean);
        }
        try {
            var parsed = JSON.parse(t);
            if (Array.isArray(parsed)) return parsed;
        } catch (e) { /* ignore */ }
        return t.split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean);
    }

    function getVendorCustomizationFilterKeys() {
        var keys = [];
        $('.vendor-customization-filter.active').each(function () {
            var v = ($(this).attr('data-level') || '').trim();
            if (v && keys.indexOf(v) < 0) keys.push(v);
        });
        return keys;
    }

    function applyClientVendorAssetFilters(items) {
        var list = (items || []).slice();
        var moqRaw = ($('#vendorAssetsMoq').val() || '').trim();
        var moqN = moqRaw ? parseInt(moqRaw, 10) : null;
        if (moqRaw && Number.isFinite(moqN) && moqN >= 1) {
            list = list.filter(function (item) {
                if ((item.asset_kind || 'prototype') !== 'prototype') return false;
                var moq = item.min_order_quantity;
                return moq != null && Number(moq) === moqN;
            });
        }
        var customKeys = getVendorCustomizationFilterKeys();
        if (customKeys.length) {
            list = list.filter(function (item) {
                if ((item.asset_kind || 'prototype') !== 'prototype') return false;
                var levels = parseCustomizationLevelsClient(item.customization_levels);
                if (!levels.length) return false;
                return customKeys.some(function (k) { return levels.indexOf(k) >= 0; });
            });
        }
        return list;
    }

    var vendorAssetsMoqReloadTimer = null;
    function scheduleVendorAssetsPickerReload() {
        if (typeof window.__vendorAssetsFetchParams === 'undefined' || !window.__vendorAssetsFetchParams) return;
        if (vendorAssetsMoqReloadTimer) clearTimeout(vendorAssetsMoqReloadTimer);
        vendorAssetsMoqReloadTimer = setTimeout(function () {
            vendorAssetsMoqReloadTimer = null;
            vendorPickerOffset = 0;
            loadVendorAssetsPickerList();
        }, 350);
    }

    $(document).on('click', '.vendor-customization-filter', function () {
        var $btn = $(this);
        $btn.toggleClass('active');
        $btn.attr('aria-pressed', $btn.hasClass('active') ? 'true' : 'false');
        scheduleVendorAssetsPickerReload();
    });

    $('#vendorAssetsMoq').on('input change', function () {
        scheduleVendorAssetsPickerReload();
    });

    $('#vendorAssetsAssetKind').on('change', function () {
        syncVendorPickerSubcategoryForAssetKind();
        updateVendorPickerPrototypeFiltersVisibility();
        updateVendorPickerLinkedLegend();
        scheduleVendorAssetsPickerReload();
    });

    $('#vendorAssetsSearch').on('keydown', function (e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            loadVendorAssetsPickerList();
        }
    });

    function fillVendorCatalogGroupSelect(manufacturerId) {
        var $sel = $('#vendorAssetsCatalogGroup');
        if (!$sel.length) return Promise.resolve();
        var prev = $sel.val();
        $sel.empty();
        $sel.append($('<option value=""></option>').text(vendorPickerTr('customProduct.vendorCatalogAll', '廠商分類 — 全部')));
        if (!manufacturerId) return Promise.resolve();
        return fetch('/api/manufacturers/' + encodeURIComponent(manufacturerId) + '/catalog-groups')
            .then(function (r) { return r.json(); })
            .then(function (data) {
                (data.flat || []).forEach(function (g) {
                    if (!g || !g.id) return;
                    $sel.append($('<option></option>').val(g.id).text(g.label || g.name));
                });
                if (prev) $sel.val(prev);
            })
            .catch(function () {});
    }

    function vendorPickerTr(key, fb) {
        var v = t(key);
        return (v && v !== key) ? v : fb;
    }

    function vendorPickerIsEn() {
        var lang = (window.i18n && typeof window.i18n.getLang === 'function') ? window.i18n.getLang() : '';
        return String(lang || '').toLowerCase().indexOf('zh') !== 0;
    }

    function vendorPickerAreaLabel(zh, en) {
        var isEn = vendorPickerIsEn();
        return isEn ? (en || zh || '') : (zh || en || '');
    }

    function appendVendorAreaTreeOptions($og, nodes, depth) {
        (nodes || []).forEach(function (node) {
            if (!node || !node.code) return;
            if (node.children && node.children.length) {
                appendVendorAreaTreeOptions($og, node.children, depth + 1);
            } else {
                var pad = depth > 0 ? Array(Math.min(depth, 2) + 1).join('\u3000') : '';
                $og.append($('<option></option>').val(node.code).text(pad + vendorPickerAreaLabel(node.zh, node.en) || node.code));
            }
        });
    }

    function fillVendorServiceAreaSelect() {
        var $sel = $('#vendorAssetsServiceArea');
        if (!$sel.length) return Promise.resolve();
        var prev = $sel.val();
        return fetch('/api/service-areas').then(function (r) { return r.json(); }).then(function (data) {
            $sel.empty();
            $sel.append($('<option value=""></option>').text(vendorPickerTr('customProduct.serviceAreaAll', '服務區域 — 全部')));
            (data.taiwan_groups || []).forEach(function (g) {
                var $og = $('<optgroup></optgroup>').attr('label', vendorPickerAreaLabel(g.zh, g.en) || vendorPickerTr('customProduct.serviceAreaTaiwan', '台灣'));
                (g.cities || []).forEach(function (c) {
                    $og.append($('<option></option>').val(c.code).text(vendorPickerAreaLabel(c.zh, c.en) || c.code));
                });
                if ($og.children().length) $sel.append($og);
            });
            (data.countries || []).filter(function (c) { return c && c.code && c.code !== 'TW'; }).forEach(function (country) {
                var $og = $('<optgroup></optgroup>').attr('label', vendorPickerAreaLabel(country.zh, country.en) || country.code);
                if (country.children && country.children.length) {
                    $og.append($('<option></option>').val(country.code).text(
                        vendorPickerAreaLabel(country.zh, country.en) + vendorPickerTr('customProduct.serviceAreaNationwideSuffix', '（全國）')
                    ));
                    appendVendorAreaTreeOptions($og, country.children, 1);
                } else {
                    $og.append($('<option></option>').val(country.code).text(vendorPickerAreaLabel(country.zh, country.en) || country.code));
                }
                $sel.append($og);
            });
            if (prev) $sel.val(prev);
        }).catch(function () {
            $sel.empty();
            $sel.append($('<option value=""></option>').text(vendorPickerTr('customProduct.serviceAreaAll', '服務區域 — 全部')));
        });
    }

    function setVendorPickerMfrScopedMode(locked) {
        $('.vendor-picker-mfr-name-cell, .vendor-picker-area-cell').toggleClass('d-none', !!locked);
        $('.vendor-picker-catalog-cell').toggleClass('d-none', !locked);
    }

    function categoryLabelForKey(key, fallback) {
        if (!key) return fallback || '';
        var tk = 'category.' + String(key);
        var translated = t(tk);
        return (translated && translated !== tk) ? translated : (fallback || key);
    }

    function getSelectedDesignCategorySummary() {
        syncCategoriesDataFromPicker();
        var mainKey = ($('#imageCategoryMainSelect').val() || '').trim();
        var subKey = ($('#imageCategorySubSelect').val() || '').trim();
        if (!mainKey) return '';
        var cat = categoriesData.find(function (c) { return String(c.key) === mainKey; });
        var mainName = cat ? categoryLabelForKey(mainKey, cat.name || mainKey) : mainKey;
        var parts = [mainName];
        if (subKey && cat && cat.subcategories && cat.subcategories.length) {
            var sub = cat.subcategories.find(function (s) { return String(s.key) === subKey; });
            var subName = sub ? categoryLabelForKey(subKey, sub.name || subKey) : subKey;
            var subTpl = vendorPickerTr('customProduct.vendorPickerSubLabel', '子：{name}');
            parts.push(subTpl.replace('{name}', subName));
        }
        return parts.join(' · ');
    }

    function fillVendorPickerSubSelectOptions(mainKey, preferredSubKey) {
        var $sub = $('#vendorAssetsPickerSubSelect');
        if (!$sub.length) return '';
        $sub.empty();
        var cat = categoriesData.find(function (c) { return String(c.key) === String(mainKey); });
        if (!cat || !cat.subcategories || !cat.subcategories.length) {
            $sub.prop('disabled', true);
            return '';
        }
        (cat.subcategories || []).forEach(function (sub) {
            var subKey = (sub.key != null && sub.key !== '') ? String(sub.key) : '';
            var subName = categoryLabelForKey(subKey, sub.name || sub.key);
            $sub.append($('<option>').attr('value', subKey).text(subName));
        });
        $sub.prop('disabled', false);
        var subKey = (preferredSubKey || '').trim();
        if (!subKey || !$sub.find('option').filter(function () { return this.value === subKey; }).length) {
            subKey = String(cat.subcategories[0].key != null ? cat.subcategories[0].key : '');
        }
        $sub.val(subKey);
        return subKey;
    }

    function populateVendorPickerCategorySelects() {
        var $main = $('#vendorAssetsPickerMainSelect');
        var $sub = $('#vendorAssetsPickerSubSelect');
        if (!$main.length) return;
        var pageMain = ($('#imageCategoryMainSelect').val() || '').trim();
        var pageSub = ($('#imageCategorySubSelect').val() || '').trim();
        $main.empty();
        categoriesData.forEach(function (c) {
            var key = (c.key != null && c.key !== '') ? String(c.key) : '';
            if (!key) return;
            var name = categoryLabelForKey(key, c.name || key);
            $main.append($('<option>').attr('value', key).text(name));
        });
        if (pageMain && $main.find('option').filter(function () { return this.value === pageMain; }).length) {
            $main.val(pageMain);
        } else if (categoriesData.length) {
            pageMain = String(categoriesData[0].key != null ? categoriesData[0].key : '');
            $main.val(pageMain);
        }
        var subKey = fillVendorPickerSubSelectOptions(pageMain, pageSub);
        if ($sub.length && !$sub.prop('disabled')) $sub.val(subKey || $sub.val());
    }

    /** 同步設計頁主／子分類（與素材庫 modal 下拉連動） */
    function applyDesignCategorySelection(mainKey, subKey) {
        mainKey = (mainKey || '').trim();
        subKey = (subKey || '').trim();
        if (!mainKey) return false;
        var mainOpt = $('#imageCategoryMainList .cat-option[data-key="' + mainKey.replace(/"/g, '&quot;') + '"]');
        if (!mainOpt.length) return false;
        mainOpt.trigger('click');
        if (subKey) {
            var subOpt = $('#imageCategorySubList .cat-option[data-key="' + subKey.replace(/"/g, '&quot;') + '"]');
            if (subOpt.length) {
                $('#imageCategorySubList .cat-option').removeClass('selected');
                subOpt.addClass('selected');
                $('#imageCategorySubSelect').val(subKey);
            }
        }
        return true;
    }

    function pickerSubcategoryAppliesToAssetKind(assetKind) {
        var kind = (assetKind != null ? assetKind : ($('#vendorAssetsAssetKind').val() || '')).trim();
        return !kind || kind === 'prototype';
    }

    function effectivePickerSubKey() {
        if (!pickerSubcategoryAppliesToAssetKind()) return '';
        return ($('#vendorAssetsPickerSubSelect').val() || '').trim();
    }

    function syncVendorPickerSubcategoryForAssetKind() {
        var kind = ($('#vendorAssetsAssetKind').val() || '').trim();
        var $sub = $('#vendorAssetsPickerSubSelect');
        var $label = $('#vendorAssetsPickerSubLabel');
        var applies = pickerSubcategoryAppliesToAssetKind(kind);
        var $syncHint = $('#vendorAssetsPickerKindSyncHint');
        if ($syncHint.length) $syncHint.toggleClass('d-none', applies);
        if ($label.length) {
            $label.text(applies
                ? (vendorPickerTr('customProduct.categorySubPrototypeOnly', '子分類（數位原型）'))
                : (vendorPickerTr('customProduct.categorySubN/aForKind', '子分類（此類型不套用）')));
        }
        if (!$sub.length) return;
        if (applies) {
            var mainKey = ($('#vendorAssetsPickerMainSelect').val() || '').trim();
            var keepSub = ($sub.val() || '').trim();
            fillVendorPickerSubSelectOptions(mainKey, keepSub);
        } else {
            $sub.empty().append($('<option value="">').text(vendorPickerTr('customProduct.categorySubDisabledOption', '— 不套用 —')));
            $sub.prop('disabled', true);
        }
        var params = (typeof window.__vendorAssetsFetchParams !== 'undefined') ? window.__vendorAssetsFetchParams : null;
        if (params && params.mode === 'category') {
            params.subKey = effectivePickerSubKey();
        }
    }

    function onVendorPickerCategoryChanged(mainKey, subKey) {
        if (!pickerSubcategoryAppliesToAssetKind()) subKey = '';
        applyDesignCategorySelection(mainKey, subKey);
        var params = (typeof window.__vendorAssetsFetchParams !== 'undefined') ? window.__vendorAssetsFetchParams : null;
        if (params && params.mode === 'category') {
            params.mainKey = mainKey;
            params.subKey = subKey || '';
            vendorPickerOffset = 0;
            loadVendorAssetsPickerList();
        }
    }

    function updateVendorPickerDesignCategoryDisplay() {
        populateVendorPickerCategorySelects();
        syncVendorPickerSubcategoryForAssetKind();
        var params = (typeof window.__vendorAssetsFetchParams !== 'undefined') ? window.__vendorAssetsFetchParams : null;
        var $hint = $('#vendorAssetsPickerCategoryMfrHint');
        if ($hint.length) {
            if (params && params.mode === 'manufacturer') {
                $hint.removeClass('d-none').text(vendorPickerTr('customProduct.vendorPickerCategoryMfrHint',
                    '變更分類會同步至設計頁生圖；下方列表仍為此廠商素材。'));
            } else {
                $hint.addClass('d-none');
            }
        }
    }

    $(document).on('change', '#vendorAssetsPickerMainSelect', function () {
        var mainKey = ($(this).val() || '').trim();
        if (!mainKey) return;
        var subKey = fillVendorPickerSubSelectOptions(mainKey, '');
        onVendorPickerCategoryChanged(mainKey, subKey);
    });

    $(document).on('change', '#vendorAssetsPickerSubSelect', function () {
        var mainKey = ($('#vendorAssetsPickerMainSelect').val() || '').trim();
        var subKey = ($(this).val() || '').trim();
        if (!mainKey) return;
        onVendorPickerCategoryChanged(mainKey, subKey);
    });

    function updateVendorPickerPrototypeFiltersVisibility() {
        var kind = ($('#vendorAssetsAssetKind').val() || '').trim();
        $('.vendor-picker-prototype-only').toggleClass('d-none', kind === 'material' || kind === 'part');
        syncVendorPickerSubcategoryForAssetKind();
    }

    function readVendorPickerPageSize() {
        try {
            var v = parseInt(localStorage.getItem(VENDOR_PICKER_PAGE_SIZE_KEY), 10);
            if (v === 12 || v === 24 || v === 48) return v;
        } catch (_) {}
        return 12;
    }

    function setVendorPickerPageSize(n) {
        vendorPickerPageSize = n;
        try { localStorage.setItem(VENDOR_PICKER_PAGE_SIZE_KEY, String(n)); } catch (_) {}
        $('#vendorAssetsPickerModal .vendor-picker-page-size-btn').removeClass('active');
        $('#vendorAssetsPickerModal .vendor-picker-page-size-btn[data-size="' + n + '"]').addClass('active');
    }

    function updateVendorPickerListPager(total, offset, limit) {
        var $range = $('#vendorAssetsListRange');
        if (typeof window.MatchdoOffsetPager !== 'undefined' && window.MatchdoOffsetPager.render) {
            window.MatchdoOffsetPager.render({
                pagerEl: document.getElementById('vendorAssetsListPager'),
                prevEl: document.getElementById('vendorAssetsListPrev'),
                nextEl: document.getElementById('vendorAssetsListNext'),
                pageNumsEl: document.getElementById('vendorAssetsListPageNums'),
                infoEl: document.getElementById('vendorAssetsListPageInfo'),
                total: total,
                offset: offset,
                limit: limit,
                pageInfoTemplate: tr('customProduct.listPageInfo', '第 {page} / {total} 頁'),
                onGoToPage: function (newOffset) {
                    vendorPickerOffset = newOffset;
                    loadVendorAssetsPickerList();
                }
            });
        }
        if ($range.length) {
            if (total) {
                var from = offset + 1;
                var to = Math.min(offset + limit, total);
                $range.text(
                    (tr('customProduct.listRange', '顯示 {from}–{to}，共 {total} 項'))
                        .replace('{from}', String(from))
                        .replace('{to}', String(to))
                        .replace('{total}', String(total))
                ).removeClass('d-none');
            } else {
                $range.addClass('d-none');
            }
        }
    }

    function vendorMfrLogoHtml(logoUrl, sizeClass) {
        var cls = sizeClass || 'vendor-asset-mfr-logo';
        var url = (logoUrl || '').trim();
        if (url) {
            return '<img src="' + url.replace(/"/g, '&quot;') + '" alt="" class="' + cls + ' rounded flex-shrink-0" loading="lazy">';
        }
        return '<span class="' + cls + ' ' + cls + '--ph rounded flex-shrink-0 d-inline-flex align-items-center justify-content-center bg-light text-secondary"><i class="bi bi-building"></i></span>';
    }

    function hideVendorManufacturerSuggest() {
        $('#vendorAssetsManufacturerSuggest').addClass('d-none').empty();
    }

    function renderVendorManufacturerSuggest(list) {
        var $box = $('#vendorAssetsManufacturerSuggest');
        if (!$box.length) return;
        if (!list || !list.length) {
            hideVendorManufacturerSuggest();
            return;
        }
        var html = list.map(function (m) {
            var name = (m.name || '').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
            var id = (m.id || '').toString().replace(/"/g, '&quot;');
            var logo = vendorMfrLogoHtml(m.logo_url, 'vendor-mfr-suggest-logo');
            return '<button type="button" class="list-group-item list-group-item-action vendor-mfr-suggest-item" role="option"' +
                ' data-mfr-id="' + id + '" data-mfr-name="' + name + '">' + logo +
                '<span class="text-truncate">' + name + '</span></button>';
        }).join('');
        $box.html(html).removeClass('d-none');
    }

    function fetchVendorManufacturerSuggest(q) {
        var params = (typeof window.__vendorAssetsFetchParams !== 'undefined') ? window.__vendorAssetsFetchParams : null;
        if (!params || params.mode !== 'category' || !params.mainKey) return;
        var seq = ++vendorMfrSuggestSeq;
        var url = '/api/manufacturers?category_key=' + encodeURIComponent(params.mainKey) +
            '&q=' + encodeURIComponent(q) + '&per_page=15';
        if (params.subKey) url += '&subcategory_key=' + encodeURIComponent(params.subKey);
        var mfrListLang = (window.i18n && typeof window.i18n.getLang === 'function') ? window.i18n.getLang() : '';
        if (mfrListLang) url += '&lang=' + encodeURIComponent(mfrListLang);
        fetch(url).then(function (r) { return r.json(); }).then(function (data) {
            if (seq !== vendorMfrSuggestSeq) return;
            var list = (data && data.manufacturers) ? data.manufacturers : [];
            renderVendorManufacturerSuggest(list);
        }).catch(function () {
            if (seq === vendorMfrSuggestSeq) hideVendorManufacturerSuggest();
        });
    }

    function applyVendorManufacturerFilterFromInput() {
        var params = (typeof window.__vendorAssetsFetchParams !== 'undefined') ? window.__vendorAssetsFetchParams : null;
        if (!params || params.mode !== 'category') return;
        vendorPickerOffset = 0;
        loadVendorAssetsPickerList();
    }

    function updateVendorPickerMultiVendorHint() {
        var $hint = $('#vendorAssetsPickerMultiVendorHint');
        if (!$hint.length) return;
        var byId = {};
        getActiveRefSourcesList().forEach(function (s) {
            if (s && s.manufacturer_id) {
                byId[s.manufacturer_id] = (s.manufacturer_name || '').trim() || (tr('customProduct.vendorFallback', '廠商'));
            }
        });
        var keys = Object.keys(byId);
        if (keys.length <= 1) {
            $hint.addClass('d-none').empty();
            return;
        }
        var names = keys.map(function (k) { return byId[k]; }).join('、');
        var tpl = tr('customProduct.multiVendorPickerHint', '參考圖已含多家廠商（{names}）的原型／材料／零件。混用可能無法由單一廠商生產，建議先與廠商溝通後再下單。');
        $hint.removeClass('d-none').text(tpl.replace('{names}', names));
    }

    function vendorDesignUrlFromSource(s) {
        if (!s || !s.manufacturer_id) return s && s.manufacturer_profile_url ? s.manufacturer_profile_url : '#';
        var u = '/custom-product.html?manufacturer_id=' + encodeURIComponent(s.manufacturer_id);
        if (s.manufacturer_name) u += '&vendor_name=' + encodeURIComponent(s.manufacturer_name);
        return u;
    }

    function vendorProfileUrlFromSource(s) {
        if (!s) return '';
        if (s.manufacturer_profile_url && String(s.manufacturer_profile_url).trim() && s.manufacturer_profile_url !== '#') {
            return String(s.manufacturer_profile_url).trim();
        }
        if (s.manufacturer_id) {
            return '/vendor-profile.html?id=' + encodeURIComponent(s.manufacturer_id);
        }
        return '';
    }

    function applyPastItemModalFindVendorLink(findVendorUrl) {
        var linkEl = document.getElementById('pastItemModalLink');
        if (!linkEl) return;
        linkEl.href = findVendorUrl || '#';
        var label = (typeof t === 'function') ? tr('home.findVendor', '找廠商訂製') : '找廠商訂製';
        linkEl.innerHTML = '<i class="bi bi-building me-1"></i>' + label;
        if (findVendorUrl && findVendorUrl !== '#') linkEl.classList.remove('d-none');
        else linkEl.classList.add('d-none');
    }

    /** 「找廠商訂製」：有引用廠商時連廠商首頁，否則 fallback 圖庫 */
    function resolvePastItemFindVendorUrl(refSourcesList, catKey, subKey) {
        var list = Array.isArray(refSourcesList) ? refSourcesList : [];
        var protoByMfr = {};
        list.forEach(function (s) {
            if (!s || !s.manufacturer_id) return;
            var kind = (s.asset_kind || 'prototype');
            if (kind === 'prototype') protoByMfr[s.manufacturer_id] = s;
        });
        var protoMfrIds = Object.keys(protoByMfr);
        if (protoMfrIds.length === 1) {
            var protoUrl = vendorProfileUrlFromSource(protoByMfr[protoMfrIds[0]]);
            if (protoUrl) return protoUrl;
        }
        var anchor = getPrototypeAnchorSource();
        if (anchor) {
            var anchorUrl = vendorProfileUrlFromSource(anchor);
            if (anchorUrl) return anchorUrl;
        }
        var allByMfr = {};
        list.forEach(function (s) {
            if (s && s.manufacturer_id) allByMfr[s.manufacturer_id] = s;
        });
        var allMfrIds = Object.keys(allByMfr);
        if (allMfrIds.length === 1) {
            var singleUrl = vendorProfileUrlFromSource(allByMfr[allMfrIds[0]]);
            if (singleUrl) return singleUrl;
        }
        if (refVendorMfrId && allMfrIds.indexOf(refVendorMfrId) !== -1) {
            return '/vendor-profile.html?id=' + encodeURIComponent(refVendorMfrId);
        }
        var q = [];
        if (catKey) q.push('category_key=' + encodeURIComponent(catKey));
        if (subKey) q.push('subcategory_key=' + encodeURIComponent(subKey));
        return '/custom/gallery.html' + (q.length ? '?' + q.join('&') : '');
    }

    function buildPastItemModalRefSourcesHtml(refSourcesList) {
        if (!refSourcesList || !refSourcesList.length) return '';
        var byMfr = {};
        refSourcesList.forEach(function (s) {
            if (!s) return;
            var mid = s.manufacturer_id || ('name:' + (s.manufacturer_name || ''));
            if (!byMfr[mid]) byMfr[mid] = { info: s, assets: [] };
            var imgKey = (s.image_url || '').trim();
            var dup = imgKey && byMfr[mid].assets.some(function (a) {
                return (a.image_url || '').trim() === imgKey;
            });
            if (!dup) byMfr[mid].assets.push(s);
        });
        var html = '';
        Object.keys(byMfr).forEach(function (mid) {
            var g = byMfr[mid];
            var profileUrl = (g.info.manufacturer_profile_url || '#').replace(/"/g, '&quot;');
            var mfrName = (g.info.manufacturer_name || vendorPickerTr('customProduct.vendorFallback', '廠商')).replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
            var designUrl = vendorDesignUrlFromSource(g.info).replace(/"/g, '&quot;');
            html += '<div class="past-ref-mfr-group text-start mb-2 pb-2 border-bottom border-white border-opacity-25">';
            html += '<div class="d-flex flex-wrap align-items-center gap-2 mb-1">';
            html += '<a href="' + profileUrl + '" target="_blank" rel="noopener" class="badge bg-primary text-decoration-none">' + mfrName + '</a>';
            html += '<a href="' + designUrl + '" target="_blank" rel="noopener" class="small text-white text-decoration-underline">' +
                vendorPickerTr('customProduct.vendorDesignLink', '用此廠商版型設計') + '</a>';
            html += '</div><div class="d-flex flex-wrap gap-2">';
            g.assets.forEach(function (s) {
                var imgUrl = (s.image_url || '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
                if (!imgUrl) return;
                var title = (s.title || '').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
                var kind;
                if (s.asset_kind === 'material') {
                    kind = vendorPickerTr('customProduct.assetKindMaterial', '材料');
                } else if (s.asset_kind === 'part') {
                    kind = vendorPickerTr('customProduct.assetKindPart', '配件／零件');
                } else if (s.asset_kind === 'other') {
                    kind = normalizePatternIntent(s.pattern_intent) === 'style'
                        ? vendorPickerTr('customProduct.refSlotPatternStyleTab', '風格參考')
                        : vendorPickerTr('customProduct.refSlotPatternPrintTab', '原圖印刷');
                } else {
                    kind = vendorPickerTr('customProduct.assetKindPrototype', '數位原型');
                }
                var angleLbl = (s.gallery_label || s.image_label || '').trim();
                var tip = (angleLbl ? angleLbl + ' · ' : (title ? title + ' · ' : '')) + mfrName + ' · ' + kind;
                var cardHref = '';
                var vid = s.vendor_asset_id ? String(s.vendor_asset_id).trim() : '';
                if (vid) {
                    var ak = String(s.asset_kind || 'prototype').trim().toLowerCase();
                    if (ak === 'other') {
                        cardHref = profileUrl && profileUrl !== '#' ? profileUrl : '';
                    } else {
                        var inspKind = (ak === 'material' || ak === 'part') ? ak : 'prototype';
                        cardHref = '/inspiration/' + inspKind + '/' + encodeURIComponent(vid);
                    }
                }
                if (!cardHref || cardHref === '#') cardHref = profileUrl && profileUrl !== '#' ? profileUrl : imgUrl;
                cardHref = String(cardHref).replace(/"/g, '&quot;');
                var capText = angleLbl || title || kind;
                html += '<a href="' + cardHref + '" target="_blank" rel="noopener" class="text-decoration-none text-center past-ref-asset-link" title="' + tip.replace(/"/g, '&quot;') + '">';
                html += '<img src="' + imgUrl + '" alt="" style="width:52px;height:52px;object-fit:contain;background:#1e293b;border-radius:6px;border:1px solid rgba(255,255,255,.35);">';
                html += '<span class="d-block small text-white mt-0 text-truncate" style="max-width:72px;font-size:.65rem;">' + capText.replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</span>';
                html += '</a>';
            });
            html += '</div></div>';
        });
        return html;
    }

    function applyPastItemModalRefSources(refSourcesList) {
        var $sec = $('#pastItemModalRefSources');
        var $inner = $('#pastItemModalRefSourcesInner');
        if (!$sec.length || !$inner.length) return;
        var list = Array.isArray(refSourcesList) ? refSourcesList : [];
        var $title = $sec.find('.detail-label').first();
        if ($title.length) {
            var base = tr('customProduct.refSourcesTitle', '引用參考圖');
            $title.text(list.length
                ? tf('customProduct.refSourcesTitleCount', '{title}（{count}）', { title: base, count: list.length })
                : base);
        }
        var html = buildPastItemModalRefSourcesHtml(list);
        if (html) {
            $inner.html(html);
            $sec.removeClass('d-none');
        } else {
            $inner.empty();
            $sec.addClass('d-none');
        }
    }

    function openImageLightbox(src, caption, imageItems, index) {
        if (!src && (!imageItems || !imageItems.length)) return false;
        if (window.MatchdoImageLightbox && typeof window.MatchdoImageLightbox.open === 'function') {
            var opts = { caption: caption || '', alt: caption || '' };
            if (imageItems && imageItems.length) {
                opts.imageItems = imageItems;
                opts.index = index || 0;
            } else {
                opts.src = src;
            }
            window.MatchdoImageLightbox.open(opts);
            return true;
        }
        return false;
    }

    function openVendorAssetCardLightbox($c) {
        if (!$c || !$c.length) return false;
        var items = vendorAssetCardImageItems($c);
        if (!items.length) return false;
        var idx = 0;
        var cover = vendorAssetCardImageUrl($c);
        for (var i = 0; i < items.length; i++) {
            if (items[i].url === cover) { idx = i; break; }
        }
        var title = vendorAssetCardCaption($c);
        return openImageLightbox(items[idx].url, title, items, idx);
    }

    function vendorAssetCardImageUrl($c) {
        if (!$c || !$c.length) return '';
        var u = ($c.attr('data-image-url') || '').trim();
        if (u) return u;
        var img = $c.find('.vendor-asset-pick-img')[0];
        return (img && img.src) ? img.src : '';
    }

    function vendorAssetCardImageUrls($c) {
        return vendorAssetCardImageItems($c).map(function (it) { return it.url; }).filter(Boolean);
    }

    function vendorAssetCardImageItems($c) {
        if (!$c || !$c.length) return [];
        var rawItems = $c.attr('data-image-items');
        if (rawItems) {
            try {
                var items = JSON.parse(rawItems.replace(/&quot;/g, '"'));
                if (Array.isArray(items) && items.length) {
                    return items.filter(function (it) { return it && it.url; });
                }
            } catch (e) { /* ignore */ }
        }
        var urls = [];
        var raw = $c.attr('data-image-urls');
        if (raw) {
            try {
                var parsed = JSON.parse(raw.replace(/&quot;/g, '"'));
                if (Array.isArray(parsed) && parsed.length) urls = parsed.filter(Boolean);
            } catch (e) { /* ignore */ }
        }
        if (!urls.length) {
        var u = vendorAssetCardImageUrl($c);
            if (u) urls = [u];
        }
        return urls.map(function (u, idx) {
            return { url: u, label: '', sort_order: idx, is_cover: idx === 0 };
        });
    }

    function fetchUrlAsDataUrl(url) {
        url = (url || '').trim();
        if (!url) return Promise.reject(new Error('empty url'));
        if (/^data:/i.test(url)) return Promise.resolve(url);
        return fetch(url).then(function (r) {
            if (!r.ok) throw new Error('fetch ' + r.status);
            return r.blob();
        }).then(function (blob) {
            return new Promise(function (resolve, reject) {
                var reader = new FileReader();
                reader.onload = function () { resolve(reader.result); };
                reader.onerror = reject;
                reader.readAsDataURL(blob);
            });
        }).catch(function () {
            // GCS CDN（media.matchdo.cc）無 CORS 時仍把選定圖放進指定槽
            return url;
        });
    }

    function vendorAssetCardCaption($c) {
        if (!$c || !$c.length) return '';
        return ($c.attr('data-title') || $c.find('.vendor-asset-title').text() || '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
    }

    function refIntentThumbCaption(item, index) {
        if (!item) return tr('customProduct.refThumbDefault', '圖') + ' ' + ((index || 0) + 1);
        var src = item.source || {};
        var label = (src.gallery_label || src.image_label || '').trim();
        if (label) return label;
        var title = (src.title || '').trim();
        if (title) return title;
        return tr('customProduct.refThumbDefault', '圖') + ' ' + ((index || 0) + 1);
    }

    function vendorImportCapacity(targetKey) {
        var roomSlot = MAX_REF_IMAGES_PER_SLOT - countSlotRefImages(targetKey);
        var roomTotal = MAX_REF_IMAGES_TOTAL - countTotalRefImages();
        return { roomSlot: roomSlot, roomTotal: roomTotal, maxAdd: Math.max(0, Math.min(roomSlot, roomTotal)) };
    }

    function buildVendorAssetBaseMeta($c, assetKind) {
        var clRaw = $c.attr('data-customization-levels');
        var clLevels = [];
        if (clRaw) {
            try { clLevels = JSON.parse(clRaw.replace(/&quot;/g, '"')); } catch (e) { /* ignore */ }
        }
        if (!Array.isArray(clLevels)) clLevels = [];
        var moqRaw = ($c.attr('data-min-order-quantity') || '').trim();
        var moqNum = moqRaw ? parseInt(moqRaw, 10) : null;
        var catalogNames = [];
        var cgnRaw = ($c.attr('data-catalog-group-names') || '').trim();
        if (cgnRaw) {
            try { catalogNames = JSON.parse(cgnRaw.replace(/&quot;/g, '"')); } catch (_) { catalogNames = []; }
        }
        if (!Array.isArray(catalogNames)) catalogNames = [];
        var materialCombo = null;
        var mcRaw = ($c.attr('data-material-combo') || '').trim();
        if (mcRaw) {
            try { materialCombo = JSON.parse(mcRaw.replace(/&quot;/g, '"')); } catch (_) { materialCombo = null; }
        }
        var metaOut = {
            vendor_asset_id: $c.attr('data-vendor-asset-id') || null,
            manufacturer_id: $c.attr('data-manufacturer-id') || null,
            manufacturer_name: $c.attr('data-manufacturer-name') || '',
            manufacturer_profile_url: $c.attr('data-manufacturer-profile-url') || '',
            category_key: ($c.attr('data-category-key') || '').trim() || null,
            subcategory_key: ($c.attr('data-subcategory-key') || '').trim() || null,
            asset_kind: assetKind,
            title: vendorAssetCardCaption($c),
            catalog_group_names: catalogNames,
            customization_levels: clLevels,
            min_order_quantity: (moqNum != null && moqNum >= 1) ? moqNum : null
        };
        if (materialCombo && materialCombo.main) metaOut.material_combo = materialCombo;
        return metaOut;
    }

    function confirmMultiVendorImport($c, onConfirm) {
        var newMfrId = ($c.attr('data-manufacturer-id') || '').trim();
        var existingIds = {};
        getActiveRefSourcesList().forEach(function (s) {
            if (s && s.manufacturer_id) existingIds[s.manufacturer_id] = true;
        });
        var existingKeys = Object.keys(existingIds);
        if (newMfrId && existingKeys.length && existingKeys.indexOf(newMfrId) === -1) {
            var mfrLabel = ($c.attr('data-manufacturer-name') || '').trim() || (tr('customProduct.vendorFallback', '廠商'));
            var cmsg = (tr('customProduct.multiVendorConfirm', '參考圖已含其他廠商素材，再加入「{name}」可能無法由單一廠商生產。仍要加入？')).replace('{name}', mfrLabel);
            if (!window.confirm(cmsg)) return;
        }
        if (typeof onConfirm === 'function') onConfirm();
    }

    function importVendorAssetImageItems(targetKey, imageItems, baseMeta, pickerModalEl) {
        if (!imageItems.length) return;
        Promise.all(imageItems.map(function (it) { return fetchUrlAsDataUrl(it.url); }))
            .then(function (dataUrls) {
                var def = getRefSlotDef(targetKey);
                var added = 0;
                dataUrls.forEach(function (dataUrl, idx) {
                    var it = imageItems[idx];
                    var importMeta = Object.assign({}, baseMeta, {
                        asset_kind: def ? def.assetKind : baseMeta.asset_kind,
                        image_url: it.url,
                        image_label: (it.label || '').trim(),
                        gallery_label: (it.label || '').trim() || undefined,
                        link_group: (it.link_group || '').trim() || undefined
                    });
                    if (def && def.patternIntent) importMeta.pattern_intent = def.patternIntent;
                    if (addRefImageToSlot(targetKey, dataUrl, importMeta)) added++;
                });
                if (!added) {
                    alert(refSlotsFullMessage());
                    return;
                }
                if (targetKey === 'prototype' && baseMeta) {
                    syncCategoryFromPrototypeAsset(baseMeta.vendor_asset_id, baseMeta.category_key, baseMeta.subcategory_key);
                }
                if (targetKey === 'material' && baseMeta && baseMeta.material_combo) {
                    refSlots.material.addon = formatMaterialComboAddon(baseMeta.material_combo);
                }
                refIntentActiveTab = targetKey;
                if (targetKey === 'prototype') {
                    prototypeLinkSummary.loaded = false;
                    refreshPrototypeLinkSummary(function () { renderIntentSlots(); });
                } else {
                    renderIntentSlots();
                }
                var pickEl = document.getElementById('vendorAssetImagesPickModal');
                if (pickEl && typeof bootstrap !== 'undefined' && bootstrap.Modal) {
                    var pickInst = bootstrap.Modal.getInstance(pickEl);
                    if (pickInst) pickInst.hide();
                }
                if (pickerModalEl && bootstrap.Modal.getInstance(pickerModalEl)) {
                    bootstrap.Modal.getInstance(pickerModalEl).hide();
                }
            })
            .catch(function () { alert(tr('customProduct.loadFailed', '讀取圖片失敗')); });
    }

    function importDigitalAssetToRefSlot(targetKey, pick) {
        if (!pick || !pick.url || !getRefSlotDef(targetKey)) return;
        var cap = vendorImportCapacity(targetKey);
        if (cap.maxAdd <= 0) {
            alert(refSlotsFullMessage());
            return;
        }
        var slotDef = getRefSlotDef(targetKey);
        var title = (pick.title || '').trim() || tr('customProduct.digitalAssetFallback', '數位資產');
        var baseMeta = {
            asset_kind: slotDef ? slotDef.assetKind : 'other',
            title: title,
            image_url: pick.url,
            from_digital_library: true,
            source_type: pick.sourceType || 'digital_asset',
            source_id: pick.sourceId || null
        };
        if (pick.material_combo && pick.material_combo.main) {
            baseMeta.material_combo = pick.material_combo;
        }
        if (slotDef && slotDef.patternIntent) baseMeta.pattern_intent = slotDef.patternIntent;
        fetchUrlAsDataUrl(pick.url).then(function (dataUrl) {
            if (!dataUrl) {
                alert(tr('customProduct.loadFailed', '讀取圖片失敗'));
                return;
            }
            var importMeta = Object.assign({}, baseMeta);
            if (!addRefImageToSlot(targetKey, dataUrl, importMeta)) {
                alert(refSlotsFullMessage());
                return;
            }
            if (targetKey === 'material' && baseMeta.material_combo) {
                refSlots.material.addon = formatMaterialComboAddon(baseMeta.material_combo);
            }
            refIntentActiveTab = targetKey;
            renderIntentSlots();
            showBootstrapTab(document.getElementById('tab-product-design'));
        }).catch(function () {
            alert(tr('customProduct.loadFailed', '讀取圖片失敗'));
        });
    }

    function openAssetPickerModalForRefSlot(slotKey) {
        if (!getRefSlotDef(slotKey)) return;
        window.__refImportTargetSlot = slotKey;
        openAssetPickerModal('refSlot');
    }

    var vendorAssetPickModalState = null;

    function updateVendorAssetPickModalCount() {
        var st = vendorAssetPickModalState;
        if (!st) return;
        var $grid = $('#vendorAssetImagesPickGrid');
        var n = $grid.find('input.vendor-asset-pick-check:checked').length;
        var tpl = tr('customProduct.vendorAssetPickCount', '已選 {n} / 最多 {max} 張');
        $('#vendorAssetImagesPickCount').text(tpl.replace('{n}', String(n)).replace('{max}', String(st.maxSelect)));
        var over = n > st.maxSelect;
        $('#vendorAssetImagesPickConfirm').prop('disabled', n < 1 || over);
    }

        function syncVendorAssetPickChecksFromSelection(selectedItems) {
            var $grid = $('#vendorAssetImagesPickGrid');
            var st = vendorAssetPickModalState;
            if (!st || !$grid.length) return;
            var urlSet = {};
            (selectedItems || []).forEach(function (it) {
                if (it && it.url) urlSet[it.url] = true;
            });
            $grid.data('link-group-sync', 1);
            $grid.find('input.vendor-asset-pick-check').each(function () {
                var i = parseInt($(this).val(), 10);
                var it = st.imageItems[i];
                $(this).prop('checked', !!(it && urlSet[it.url]));
            });
            $grid.removeData('link-group-sync');
            updateVendorAssetPickModalCount();
        }

        function handleVendorAssetPickCheckChange($cb, idx) {
            var st = vendorAssetPickModalState;
            if (!st) return;
            var $grid = $('#vendorAssetImagesPickGrid');
            if ($grid.data('link-group-sync')) return;
            var it = st.imageItems[idx];
            if (!it || !it.url) return;
            if (isVendorPickDisplayOnlyItem(it)) {
                $cb.prop('checked', false);
                alert(tr('customProduct.imageDisplayOnly', '此圖僅展示，不可選用。'));
                updateVendorAssetPickModalCount();
                return;
            }

            if (st.targetKey === 'prototype' && typeof MatchdoImageLinkGroups !== 'undefined') {
                if (!$cb.prop('checked')) {
                    updateVendorAssetPickModalCount();
                    return;
                }
                var before = [];
                $grid.find('input.vendor-asset-pick-check:checked').each(function () {
                    var i = parseInt($(this).val(), 10);
                    if (i === idx) return;
                    var row = st.imageItems[i];
                    if (row && row.url) {
                        before.push({
                            url: row.url,
                            label: (row.label || '').trim(),
                            link_group: row.link_group || ''
                        });
                    }
                });
                var merged = MatchdoImageLinkGroups.toggleLinkedPrototypePick(
                    st.imageItems,
                    before,
                    it.url,
                    {
                        maxSelect: st.maxSelect,
                        labelForItem: function (row) { return (row.label || '').trim(); }
                    }
                );
                if (merged.action === 'blocked' && merged.reason === 'max') {
                    $cb.prop('checked', false);
                    alert(tr('customProduct.vendorAssetPickMaxAlert', '此類參考圖最多還能加 {max} 張。').replace('{max}', String(st.maxSelect)));
                    updateVendorAssetPickModalCount();
                    return;
                }
                if (merged.truncated) {
                    alert(tr('customProduct.vendorAssetPickMaxAlert', '此類參考圖最多還能加 {max} 張。').replace('{max}', String(st.maxSelect)));
                }
                syncVendorAssetPickChecksFromSelection(merged.selected);
                return;
            }

            var checked = $grid.find('input.vendor-asset-pick-check:checked');
            if (checked.length > st.maxSelect) {
                $cb.prop('checked', false);
                alert(tr('customProduct.vendorAssetPickMaxAlert', '此類參考圖最多還能加 {max} 張。').replace('{max}', String(st.maxSelect)));
            }
            updateVendorAssetPickModalCount();
        }

        function openVendorAssetImagePickModal(opts) {
        opts = opts || {};
        var imageItems = opts.imageItems || [];
        var maxSelect = opts.maxSelect || 1;
        var targetKey = opts.targetKey;
        var baseMeta = opts.baseMeta;
        var pickerModalEl = opts.pickerModalEl;
        var assetTitle = opts.assetTitle || '';
        if (!imageItems.length || maxSelect < 1) return;

        var selectableCount = filterSelectableVendorImageItems(imageItems).length;
        if (!selectableCount) {
            alert(tr('customProduct.prototypeNoSelectableAngles', '此原型沒有可引用的角度圖（皆設為僅展示，或已全部加入）。'));
            return;
        }

        vendorAssetPickModalState = {
            imageItems: imageItems,
            maxSelect: maxSelect,
            targetKey: targetKey,
            baseMeta: baseMeta,
            pickerModalEl: pickerModalEl
        };

        var subTpl = tr('customProduct.vendorAssetPickImagesSubtitle', '「{title}」共 {total} 張，最多可選 {max} 張加入「{slot}」。');
        var slotDef = getRefSlotDef(targetKey);
        $('#vendorAssetImagesPickSubtitle').text(subTpl
            .replace('{title}', assetTitle || '—')
            .replace('{total}', String(imageItems.length))
            .replace('{max}', String(maxSelect))
            .replace('{slot}', slotDef ? refIntentTabLabel(slotDef) : ''));

        var $scopeBlock = $('#vendorAssetImagesPickScope');
        $scopeBlock.empty().addClass('d-none');
        if (targetKey === 'prototype' && baseMeta && appendPrototypeScopeInline($scopeBlock, baseMeta)) {
            $scopeBlock.removeClass('d-none');
        }

        var $grid = $('#vendorAssetImagesPickGrid').empty();
        var displayOnlyLbl = tr('customProduct.imageDisplayOnlyBadge', '僅展示');
        imageItems.forEach(function (it, idx) {
            var label = (it.label || '').trim() || (tr('customProduct.refThumbDefault', '圖') + ' ' + (idx + 1));
            var safeLabel = label.replace(/</g, '&lt;').replace(/>/g, '&gt;');
            var displayOnly = isVendorPickDisplayOnlyItem(it);
            var $col = $('<div class="col-6 col-sm-4 col-md-3"></div>');
            var $label = $('<label class="vendor-asset-pick-item position-relative' +
                (displayOnly ? ' vendor-asset-pick-item--display-only' : '') + '"></label>');
            var $cb = $('<input type="checkbox" class="vendor-asset-pick-check">').attr('value', String(idx));
            if (displayOnly) {
                $cb.prop('disabled', true).attr('title', tr('customProduct.imageDisplayOnly', '此圖僅展示，不可選用。'));
            }
            var $wrap = $('<div class="vendor-asset-pick-item-img-wrap"></div>');
            $wrap.append($('<img alt="">').attr('src', it.url).attr('loading', 'lazy'));
            if (!displayOnly) {
                $wrap.append($('<span class="vendor-asset-pick-item-check" aria-hidden="true"></span>'));
            } else {
                $wrap.append($('<span class="badge bg-secondary position-absolute top-0 start-0 m-1" style="z-index:2;font-size:.65rem"></span>')
                    .text(displayOnlyLbl));
            }
            $wrap.append($('<button type="button" class="vendor-asset-pick-preview-btn" title="' +
                (tr('customProduct.zoomImage', '放大預覽').replace(/"/g, '&quot;')) + '"><i class="bi bi-zoom-in"></i></button>')
                .on('click', function (e) {
                    e.preventDefault();
                    e.stopPropagation();
                    openImageLightbox(it.url, assetTitle + ' · ' + label, imageItems, idx);
                }));
            $label.append($cb).append($wrap).append($('<div class="vendor-asset-pick-item-label"></div>').html(
                safeLabel + (displayOnly ? (' <span class="text-muted">(' + displayOnlyLbl.replace(/</g, '&lt;') + ')</span>') : '')
            ));
            if (!displayOnly) {
                $cb.on('change', function () {
                    handleVendorAssetPickCheckChange($(this), idx);
                });
            } else {
                $label.on('click', function (e) {
                    if (e.target.closest('.vendor-asset-pick-preview-btn')) return;
                    e.preventDefault();
                });
            }
            $col.append($label);
            $grid.append($col);
        });

        updateVendorAssetPickModalCount();
        if (window.i18n && typeof window.i18n.applyPage === 'function') window.i18n.applyPage();

        showBootstrapModal(document.getElementById('vendorAssetImagesPickModal'));
    }

    function startVendorAssetImport($c, pickerModalEl) {
        var allImageItems = vendorAssetCardImageItems($c);
        if (!allImageItems.length) return;
        var assetKind = ($c.attr('data-asset-kind') || 'prototype').trim();
        var targetKey = null;
        try { targetKey = window.__refImportTargetSlot; } catch (e) { targetKey = null; }
        try { window.__refImportTargetSlot = null; } catch (e2) {}
        if (!targetKey || !getRefSlotDef(targetKey)) targetKey = intentKeyFromAssetKind(assetKind);
        var comboAttr = ($c.attr('data-material-combo') || '').trim();
        if (comboAttr) {
            try {
                var comboParsed = JSON.parse(comboAttr.replace(/&quot;/g, '"'));
                if (comboParsed && comboParsed.main) targetKey = 'material';
            } catch (comboErr) { /* ignore */ }
        }

        var imageItems = allImageItems;
        if (targetKey === 'prototype') {
            var pickAssetId = ($c.attr('data-vendor-asset-id') || '').trim();
            var lock = getPrototypeLockVendorAssetId();
            if (lock && pickAssetId && pickAssetId !== lock) {
                alert(tr('customProduct.prototypeLockDifferentAssetPicker',
                    '原型已鎖定，無法選擇其他數位原型。請先清空設計頁「原型」類別，或點選已鎖定的同一素材以加入其他角度。'));
                return;
            }
            if (!lock && countSlotRefImages('prototype') > 0) {
                alert(tr('customProduct.prototypeNeedVendorFirst',
                    '原型已使用本機上傳的圖片。若要使用廠商數位原型，請先清空「原型」類別，再從素材庫選擇。'));
                return;
            }
            if (assetKind !== 'prototype') {
                alert(tr('customProduct.prototypeVendorKindOnly',
                    '「原型」類別僅能加入數位原型素材。'));
                return;
            }
            if (!filterPrototypeVendorImageItems(allImageItems).length) {
                alert(tr('customProduct.prototypeNoSelectableAngles', '此原型沒有可引用的角度圖（皆設為僅展示，或已全部加入）。'));
                return;
            }
        } else if (assetKind === 'material' || targetKey === 'material' || assetKind === 'part' || targetKey === 'part') {
            if (!filterSelectableVendorImageItems(allImageItems).length) {
                alert(assetKind === 'material' || targetKey === 'material'
                    ? tr('customProduct.materialNoSelectableSwatches',
                        '此材料沒有可選用的色卡（封面多色色卡僅展示）。請先在素材庫上傳至少一張單色樣張。')
                    : tr('customProduct.partNoSelectableImages', '此配件沒有可引用的圖片（皆設為僅展示）。'));
                return;
            }
        }

        var selectableForImport = (targetKey === 'prototype')
            ? filterPrototypeVendorImageItems(imageItems)
            : filterSelectableVendorImageItems(imageItems);

        var cap = vendorImportCapacity(targetKey);
        if (cap.maxAdd <= 0) {
            alert(refSlotsFullMessage());
            return;
        }

        var baseMeta = buildVendorAssetBaseMeta($c, assetKind);
        var assetTitle = vendorAssetCardCaption($c);

        if (selectableForImport.length === 1 && imageItems.length === 1) {
            confirmMultiVendorImport($c, function () {
                importVendorAssetImageItems(targetKey, selectableForImport, baseMeta, pickerModalEl);
            });
            return;
        }

        confirmMultiVendorImport($c, function () {
            openVendorAssetImagePickModal({
                imageItems: imageItems,
                maxSelect: Math.min(cap.maxAdd, selectableForImport.length),
                targetKey: targetKey,
                baseMeta: baseMeta,
                pickerModalEl: pickerModalEl,
                assetTitle: assetTitle
            });
        });
    }

    function openRefImagePreviewModal(slotKey, itemIndex) {
        var g = refSlots[slotKey];
        if (!g || !g.items || !g.items.length) return;
        var idx = (itemIndex != null && !isNaN(itemIndex)) ? itemIndex : 0;
        if (idx < 0 || idx >= g.items.length) idx = 0;
        var item = g.items[idx];
        if (!item || !item.url) return;
        var def = getRefSlotDef(slotKey);
        var label = def ? t(def.titleKey) : (vendorPickerTr('customProduct.refPreviewTitle', '參考圖'));
        var src = item.source;
        if (src && src.image_label) label += ' · ' + src.image_label;
        else if (src && src.title) label += ' · ' + src.title;
        var refItems = g.items.map(function (it, i) {
            return { url: it.url, label: refIntentThumbCaption(it, i) };
        });
        if (openImageLightbox(item.url, label, refItems, idx)) return;
        $('#pastItemModal').data('redesignCategoryKey', ($('#imageCategoryMainSelect').val() || '').trim())
            .data('redesignSubcategoryKey', ($('#imageCategorySubSelect').val() || '').trim());
        if (window.i18n && typeof window.i18n.applyPage === 'function') window.i18n.applyPage();
        $('#pastItemModalLabel').text(label);
        var inner = document.getElementById('pastItemModalBodyInner');
        if (inner) inner.innerHTML = '<img src="' + String(item.url).replace(/"/g, '&quot;') + '" alt="">';
        $('#pastItemModalPrompt').text((g.addon || '').trim() || tr('customProduct.noneValue', '（無）'));
        $('#pastItemModalSeed').text('—');
        $('#pastItemModalOwner').text('—');
        applyPastItemModalRefSources(src ? [src] : []);
        $('#pastItemModalShowSection').addClass('d-none');
        var linkEl = document.getElementById('pastItemModalLink');
        if (linkEl) linkEl.classList.add('d-none');
        showBootstrapModal(document.getElementById('pastItemModal'));
    }

    function buildVendorAssetCardHtml(item) {
        var imgUrl = (item.image_url || '').replace(/"/g, '&quot;');
        var title = (item.title || '').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        var mfrName = vendorItemManufacturerName(item).replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        var mfrLogo = vendorMfrLogoHtml(item.manufacturer_logo_url, 'vendor-asset-mfr-logo');
        var profileUrl = (item.manufacturer_profile_url || '#').replace(/"/g, '&quot;');
        var assetId = (item.id || '').toString().replace(/"/g, '&quot;');
        var mfrId = (item.manufacturer_id || '').toString().replace(/"/g, '&quot;');
        var assetKind = (item.asset_kind || 'prototype').replace(/"/g, '&quot;');
        var meta = '';
        if (item.style_label) {
            meta += '<span class="badge bg-light text-secondary border mb-1">' + item.style_label + '</span> ';
        }
        if (item.catalog_groups && item.catalog_groups.length) {
            item.catalog_groups.forEach(function (g) {
                if (!g || !g.name) return;
                var gn = String(g.name).replace(/</g, '&lt;').replace(/>/g, '&gt;');
                meta += '<span class="badge bg-light text-secondary border mb-1">' + gn + '</span> ';
            });
        }
        if (item.color_label) {
            meta += '<span class="badge bg-light text-secondary border mb-1">' + item.color_label + '</span> ';
        }
        if (item.asset_kind === 'material') {
            meta += '<span class="badge bg-success-subtle text-success border mb-1">' + (tr('customProduct.assetKindMaterial', '材料')) + '</span> ';
        } else if (item.asset_kind === 'part') {
            meta += '<span class="badge bg-warning-subtle text-warning border mb-1">' + (tr('customProduct.assetKindPart', '配件／零件')) + '</span> ';
        } else if (item.asset_kind === 'prototype') {
            meta += '<span class="badge bg-primary-subtle text-primary border mb-1">' + (tr('customProduct.assetKindPrototype', '數位原型')) + '</span> ';
            if (item.min_order_quantity != null && Number(item.min_order_quantity) >= 1) {
                var moqBadge = (tr('customProduct.moqBadge', 'MOQ {n}')).replace(/\{n\}/g, String(item.min_order_quantity));
                meta += '<span class="badge bg-light text-dark border mb-1">' + moqBadge.replace(/</g, '&lt;') + '</span> ';
            }
            meta += buildPrototypeCustomizationBadgesHtml(item);
        }
        var pickHint = (tr('customProduct.vendorAssetPickHint', '單擊加入參考圖；雙擊或按 🔍 放大')).replace(/"/g, '&quot;');
        var zoomTitle = (tr('customProduct.zoomImage', '放大預覽')).replace(/"/g, '&quot;');
        var imageUrls = (item.image_urls && item.image_urls.length) ? item.image_urls : (item.image_url ? [item.image_url] : []);
        var imageItems = (item.image_items && item.image_items.length) ? item.image_items : imageUrls.map(function (u, ii) {
            return { url: u, label: '', sort_order: ii, is_cover: ii === 0 };
        });
        var imageUrlsJson = JSON.stringify(imageUrls).replace(/"/g, '&quot;');
        var imageItemsJson = JSON.stringify(imageItems).replace(/"/g, '&quot;');
        var clLevelsJson = (item.customization_levels && item.customization_levels.length)
            ? JSON.stringify(item.customization_levels).replace(/"/g, '&quot;') : '';
        var moqAttr = (item.min_order_quantity != null && Number(item.min_order_quantity) >= 1)
            ? String(item.min_order_quantity) : '';
        var catKeyAttr = (item.category_key != null && String(item.category_key).trim())
            ? String(item.category_key).trim().replace(/"/g, '&quot;') : '';
        var subKeyAttr = (item.subcategory_key != null && String(item.subcategory_key).trim())
            ? String(item.subcategory_key).trim().replace(/"/g, '&quot;') : '';
        var catalogNamesAttr = '';
        if (item.catalog_groups && item.catalog_groups.length) {
            var cgn = item.catalog_groups.map(function (g) { return g && g.name ? String(g.name).trim() : ''; }).filter(Boolean);
            if (cgn.length) catalogNamesAttr = JSON.stringify(cgn).replace(/"/g, '&quot;');
        }
        var coverImgLabel = (imageItems[0] && imageItems[0].label) ? String(imageItems[0].label).trim() : '';
        var coverLabelHtml = coverImgLabel
            ? '<div class="small text-muted text-truncate vendor-asset-image-label" title="' + coverImgLabel.replace(/"/g, '&quot;').replace(/</g, '&lt;') + '">' +
            coverImgLabel.replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</div>' : '';
        if (item.is_linked_to_prototype) {
            var linkedBadge = (tr('customProduct.vendorAssetLinkedBadge', '廠商推薦')).replace(/</g, '&lt;');
            meta += '<span class="badge vendor-asset-linked-badge mb-1">' + linkedBadge + '</span> ';
        }
        if (item.production_type_label) {
            meta += '<span class="badge bg-info-subtle text-info border mb-1">' + String(item.production_type_label).replace(/</g, '&lt;') + '</span> ';
        }
        if (item.capabilities && item.capabilities.length) {
            item.capabilities.forEach(function (cap) {
                var lbl = (cap && (cap.label || cap.name_zh)) ? (cap.label || cap.name_zh) : '';
                if (lbl) meta += '<span class="badge bg-light text-primary border mb-1">' + String(lbl).replace(/</g, '&lt;') + '</span> ';
            });
        } else if (item.capability_labels && item.capability_labels.length) {
            item.capability_labels.forEach(function (lbl) {
                if (lbl) meta += '<span class="badge bg-light text-primary border mb-1">' + String(lbl).replace(/</g, '&lt;') + '</span> ';
            });
        }
        var multiBadge = imageUrls.length > 1
            ? '<span class="badge bg-dark position-absolute top-0 start-0 m-1" style="z-index:2;font-size:.65rem">' + imageUrls.length + ' ' + (tr('customProduct.imageCountUnit', '張')) + '</span>' : '';
        var linkedCardClass = item.is_linked_to_prototype ? ' vendor-asset-card--vendor-linked' : '';
        return '<div class="col-6 col-md-4 col-lg-3"><div class="card h-100 vendor-asset-card' + linkedCardClass + '"' +
            ' data-image-url="' + imgUrl + '" data-image-urls="' + imageUrlsJson + '" data-image-items="' + imageItemsJson + '" data-vendor-asset-id="' + assetId + '" data-manufacturer-id="' + mfrId + '"' +
            ' data-manufacturer-name="' + mfrName + '" data-manufacturer-profile-url="' + profileUrl + '"' +
            ' data-asset-kind="' + assetKind + '" data-title="' + title + '"' +
            (catKeyAttr ? ' data-category-key="' + catKeyAttr + '"' : '') +
            (subKeyAttr ? ' data-subcategory-key="' + subKeyAttr + '"' : '') +
            (catalogNamesAttr ? ' data-catalog-group-names="' + catalogNamesAttr + '"' : '') +
            (clLevelsJson ? ' data-customization-levels="' + clLevelsJson + '"' : '') +
            (moqAttr ? ' data-min-order-quantity="' + moqAttr + '"' : '') + '>' +
            '<div class="vendor-asset-pick-zone position-relative" role="button" tabindex="0" title="' + pickHint + '">' +
            multiBadge +
            '<button type="button" class="vendor-asset-zoom-btn" title="' + zoomTitle + '" aria-label="' + zoomTitle + '"><i class="bi bi-zoom-in"></i></button>' +
            '<img class="card-img-top vendor-asset-pick-img" src="' + imgUrl + '" alt="" loading="lazy" style="height:120px;object-fit:cover;" title="' + zoomTitle + '">' +
            '</div>' +
            '<div class="card-body p-2 vendor-asset-card-meta">' + meta +
            '<div class="fw-semibold small text-truncate vendor-asset-title" title="' + title + '">' + title + '</div>' +
            coverLabelHtml +
            '<div class="d-flex align-items-center gap-1 mt-1 vendor-asset-mfr-row">' +
            mfrLogo +
            '<a href="' + profileUrl + '" class="small text-primary text-decoration-none vendor-asset-mfr-link text-truncate flex-grow-1" target="_blank" rel="noopener" title="' + mfrName + '">' + mfrName + '</a>' +
            '<button type="button" class="btn btn-link btn-sm p-0 vendor-asset-mfr-search-btn flex-shrink-0" data-mfr-name="' + mfrName + '" title="' +
            (tr('customProduct.vendorFillSearch', '填入廠商名稱篩選')).replace(/"/g, '&quot;') + '"><i class="bi bi-search"></i></button>' +
            '</div></div></div></div>';
    }

    function bindVendorAssetCardClicks($list, modalEl) {
        $list.find('.vendor-asset-zoom-btn').off('click').on('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            var $c = $(this).closest('.vendor-asset-card');
            openVendorAssetCardLightbox($c);
        });
        $list.find('.vendor-asset-pick-img').off('dblclick').on('dblclick', function (e) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            var $c = $(this).closest('.vendor-asset-card');
            openVendorAssetCardLightbox($c);
        });
        $list.find('.vendor-asset-card-meta, .vendor-asset-mfr-link, .vendor-asset-mfr-search-btn, .vendor-asset-title').off('mousedown click pointerdown')
            .on('mousedown click pointerdown', function (e) { e.stopPropagation(); });
        $list.find('.vendor-asset-mfr-search-btn').off('click').on('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            var name = ($(this).attr('data-mfr-name') || '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
            if (!name) return;
            var $cell = $('.vendor-picker-mfr-name-cell');
            var $input = $('#vendorAssetsManufacturerName');
            if ($cell.hasClass('d-none') || !$input.length) {
                alert(tr('customProduct.vendorSearchLocked', '此模式已鎖定單一廠商，無法使用廠商名稱篩選。'));
                return;
            }
            var mfrId = ($c.attr('data-manufacturer-id') || '').trim();
            $input.val(name);
            $('#vendorAssetsManufacturerId').val(mfrId);
            hideVendorManufacturerSuggest();
            var $more = $('.vendor-picker-more-filters');
            if ($more.length && !$more[0].open) $more[0].open = true;
            vendorPickerOffset = 0;
            loadVendorAssetsPickerList();
        });
        $list.find('.vendor-asset-pick-zone, .vendor-asset-pick-img').off('click keydown').on('click keydown', function (e) {
            if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
            if (e.type === 'keydown') e.preventDefault();
            if (e.type === 'click' && (e.detail > 1 || e.defaultPrevented)) return;
            if ($(e.target).closest('.vendor-asset-zoom-btn').length) return;
            var sel = window.getSelection && window.getSelection();
            if (sel && sel.toString && sel.toString().trim()) return;
            var $c = $(this).closest('.vendor-asset-card');
            if ($c.hasClass('vendor-asset-card--prototype-locked-out')) {
                alert(tr('customProduct.prototypeLockDifferentAssetPicker',
                    '原型已鎖定，無法選擇其他數位原型。請先清空設計頁「原型」類別，或點選已鎖定的同一素材以加入其他角度。'));
                return;
            }
            startVendorAssetImport($c, modalEl);
        });
    }

    function buildVendorAssetsFetchUrl(params) {
        var assetKind = ($('#vendorAssetsAssetKind').val() || '').trim();
        var subForApi = pickerSubcategoryAppliesToAssetKind(assetKind) ? (params.subKey || effectivePickerSubKey()) : '';
        var url = '';
        if (params.mode === 'category' && params.mainKey) {
            url = '/api/vendor-assets?category_key=' + encodeURIComponent(params.mainKey);
            if (subForApi) {
                url += '&subcategory_key=' + encodeURIComponent(subForApi);
            }
        } else if (params.mode === 'manufacturer' && params.manufacturerId) {
            url = '/api/vendor-assets?manufacturer_id=' + encodeURIComponent(params.manufacturerId);
        }
        var styleKey = ($('#vendorAssetsStyleKey').val() || '').trim();
        if (styleKey) url += '&style_key=' + encodeURIComponent(styleKey);
        var colorQ = ($('#vendorAssetsColor').val() || '').trim();
        if (colorQ) url += '&color=' + encodeURIComponent(colorQ);
        var keyword = ($('#vendorAssetsSearch').val() || '').trim();
        if (keyword) url += '&q=' + encodeURIComponent(keyword);
        if (params.mode === 'category') {
            var mfrIdFilter = ($('#vendorAssetsManufacturerId').val() || '').trim();
            if (mfrIdFilter) {
                url += '&manufacturer_id=' + encodeURIComponent(mfrIdFilter);
            } else {
                var mfrName = ($('#vendorAssetsManufacturerName').val() || '').trim();
                if (mfrName) url += '&manufacturer_name=' + encodeURIComponent(mfrName);
            }
            var areaCode = ($('#vendorAssetsServiceArea').val() || '').trim();
            if (areaCode) url += '&service_area=' + encodeURIComponent(areaCode);
        }
        if (assetKind) url += '&asset_kind=' + encodeURIComponent(assetKind);
        if (params.mode === 'manufacturer') {
            var catalogGroupId = ($('#vendorAssetsCatalogGroup').val() || '').trim();
            if (catalogGroupId) url += '&catalog_group_id=' + encodeURIComponent(catalogGroupId);
        }
        var moqExact = ($('#vendorAssetsMoq').val() || '').trim();
        if (moqExact && parseInt(moqExact, 10) >= 1) {
            url += '&min_order_quantity=' + encodeURIComponent(moqExact);
        }
        var customKeys = getVendorCustomizationFilterKeys();
        if (customKeys.length) {
            url += '&customization_levels=' + encodeURIComponent(customKeys.join(','));
        }
        var pickerKind = ($('#vendorAssetsAssetKind').val() || '').trim();
        var protoLockId = getPrototypeLockVendorAssetId();
        if (protoLockId && (pickerKind === 'material' || pickerKind === 'part')) {
            url += '&for_prototype_asset_id=' + encodeURIComponent(protoLockId);
        }
        if (params.hasPrototypeLinks) {
            url += '&has_prototype_links=1';
        }
        url += '&limit=' + encodeURIComponent(String(vendorPickerPageSize));
        url += '&offset=' + encodeURIComponent(String(vendorPickerOffset));
        return url;
    }

    function loadVendorAssetsPickerList() {
        var params = (typeof window.__vendorAssetsFetchParams !== 'undefined') ? window.__vendorAssetsFetchParams : null;
        if (!params) return;
        var url = buildVendorAssetsFetchUrl(params);
        if (!url) return;
        var seq = ++vendorPickerLoadSeq;
        var $list = $('#vendorAssetsList');
        var $empty = $('#vendorAssetsEmpty');
        var $loading = $('#vendorAssetsLoading');
        var modalEl = document.getElementById('vendorAssetsPickerModal');
        $list.empty().addClass('d-none');
        $empty.addClass('d-none');
        $loading.removeClass('d-none').text(tr('home.loading', '載入中…'));
        var fetchOpts = { cache: 'no-store' };
        var fetchPromise = (typeof window.AuthService !== 'undefined' && typeof window.AuthService.getSession === 'function')
            ? window.AuthService.getSession().then(function (session) {
                if (session && session.access_token) {
                    fetchOpts.headers = { Authorization: 'Bearer ' + session.access_token };
                }
                return fetch(url, fetchOpts);
            })
            : fetch(url, fetchOpts);
        fetchPromise.then(function (r) {
            return r.json().then(function (data) { return { ok: r.ok, status: r.status, data: data || {} }; });
        }).then(function (res) {
            if (seq !== vendorPickerLoadSeq) return;
            $loading.addClass('d-none');
            var data = res.data;
            if (!res.ok) {
                var errMsg = data.error || data.message || ('HTTP ' + res.status);
                if (data.message && String(data.message).indexOf('vendor-assets') >= 0) {
                    errMsg += ' — ' + data.message;
                }
                $empty.removeClass('d-none').text(errMsg);
                return;
            }
            var items = (data && data.items) ? data.items : [];
            return enrichVendorAssetItemsManufacturerNames(items).then(function (enriched) {
            if (seq !== vendorPickerLoadSeq) return;
            items = applyClientVendorAssetFilters(enriched);
            var total = (data && data.total != null) ? Number(data.total) : items.length;
            if (!Number.isFinite(total) || total < items.length) total = items.length;
            vendorPickerLastTotal = total;
            if (items.length && vendorPickerOffset >= total) {
                vendorPickerOffset = Math.max(0, total - vendorPickerPageSize);
                if (vendorPickerOffset > 0) {
                    loadVendorAssetsPickerList();
                    return;
                }
            }
            updateVendorPickerListPager(total, vendorPickerOffset, vendorPickerPageSize);
            updateVendorPickerMultiVendorHint();
            if (!items.length) {
                $empty.removeClass('d-none').text(tr('customProduct.vendorAssetsEmptyFiltered', '此條件下尚無符合的素材，請調整篩選或清除後重試。'));
                return;
            }
            $list.empty().removeClass('d-none');
            items.forEach(function (item) { $list.append(buildVendorAssetCardHtml(item)); });
            bindVendorAssetCardClicks($list, modalEl);
            applyPrototypeLockToVendorPickerCards($list);
            updateVendorPickerPrototypeLockHint();
            updateVendorPickerLinkedLegend();
            updateVendorPickerUnsupportedScopeHint();
            });
        }).catch(function () {
            if (seq !== vendorPickerLoadSeq) return;
            $loading.addClass('d-none');
            $empty.removeClass('d-none').text(tr('customProduct.loadFailed', '載入失敗'));
        });
    }

    var vendorMfrNameByIdCache = window.__vendorMfrNameByIdCache || (window.__vendorMfrNameByIdCache = {});

    function isGenericVendorDisplayName(name) {
        var raw = (name != null ? String(name) : '').trim();
        var low = raw.toLowerCase();
        return !raw || raw === '廠商' || low === 'vendor' || low === 'manufacturer' || low === '厂商';
    }

    /** 與 buildVendorAssetCardHtml 相同：廠商顯示名稱（略過 API 占位「廠商」） */
    function vendorItemManufacturerName(item) {
        var mfrId = (item && item.manufacturer_id) ? String(item.manufacturer_id).trim() : '';
        if (mfrId && vendorMfrNameByIdCache[mfrId] && !isGenericVendorDisplayName(vendorMfrNameByIdCache[mfrId])) {
            return vendorMfrNameByIdCache[mfrId];
        }
        var raw = (item && item.manufacturer_name ? String(item.manufacturer_name) : '').trim();
        if (raw && !isGenericVendorDisplayName(raw)) return raw;
        return (tr('customProduct.vendorFallback', '廠商'));
    }

    function attachManufacturerLogosToItems(items, manufacturers) {
        var list = (items || []).slice();
        if (!list.length) return list;
        var logoById = {};
        (manufacturers || []).forEach(function (m) {
            var id = (m && m.id) ? String(m.id).trim() : '';
            var logo = (m && m.logo_url) ? String(m.logo_url).trim() : '';
            if (id && logo) logoById[id] = logo;
        });
        if (!Object.keys(logoById).length) return list;
        return list.map(function (it) {
            if ((it.manufacturer_logo_url || '').trim()) return it;
            var id = (it.manufacturer_id || '').trim();
            if (id && logoById[id]) return Object.assign({}, it, { manufacturer_logo_url: logoById[id] });
            return it;
        });
    }

    /** 列表 API 若仍回占位「廠商」，改以 GET /api/manufacturers/:id 補真實名稱（與控制台同源） */
    function enrichVendorAssetItemsManufacturerNames(items) {
        var list = (items || []).slice();
        var need = [];
        list.forEach(function (it) {
            var id = (it.manufacturer_id || '').trim();
            if (!id) return;
            if (!isGenericVendorDisplayName(vendorItemManufacturerName(it))) return;
            if (vendorMfrNameByIdCache[id] && !isGenericVendorDisplayName(vendorMfrNameByIdCache[id])) return;
            need.push(id);
        });
        need = need.filter(function (id, i, arr) { return arr.indexOf(id) === i; });
        if (!need.length) return Promise.resolve(list);
        return Promise.all(need.map(function (id) {
            if (vendorMfrNameByIdCache[id] && !isGenericVendorDisplayName(vendorMfrNameByIdCache[id])) {
                return Promise.resolve();
            }
            return fetch('/api/manufacturers/' + encodeURIComponent(id), { cache: 'no-store' })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (m) {
                    var n = (m && m.name) ? String(m.name).trim() : '';
                    if (n && !isGenericVendorDisplayName(n)) vendorMfrNameByIdCache[id] = n;
                })
                .catch(function () {});
        })).then(function () {
            return list.map(function (it) {
                var id = (it.manufacturer_id || '').trim();
                if (id && vendorMfrNameByIdCache[id] && !isGenericVendorDisplayName(vendorMfrNameByIdCache[id])) {
                    return Object.assign({}, it, { manufacturer_name: vendorMfrNameByIdCache[id] });
                }
                return it;
            });
        });
    }

    function syncVendorStylesTabFiltersToPicker() {
        var bsId = ($('#bs-manufacturer-id').val() || '').trim();
        var bsName = ($('#bs-manufacturer-name').val() || '').trim();
        var bsQ = ($('#bs-filter-q').val() || '').trim();
        $('#vendorAssetsManufacturerId').val(bsId);
        $('#vendorAssetsManufacturerName').val(bsName);
        $('#vendorAssetsSearch').val(bsQ);
        $('#vendorAssetsAssetKind').val('prototype');
    }

    function isVendorStylesTabActive() {
        var $panel = $('#panel-vendor-styles');
        if ($panel.length && ($panel.hasClass('active') || $panel.hasClass('show'))) return true;
        try {
            return new URLSearchParams(window.location.search).get('tab') === 'vendor-styles';
        } catch (e) {
            return false;
        }
    }

    /** 廠商版型 Tab 專用查詢（不依素材庫 modal 子分類／asset_kind 狀態） */
    function buildOfficialStylesFetchUrl(mainKey, subKey, assetKind) {
        if (!mainKey) return '';
        var kind = (assetKind != null ? assetKind : ($('#bs-official-asset-kind').val() || '')).trim();
        var url = '/api/official-assets?category_key=' + encodeURIComponent(mainKey);
        if (kind === 'prototype' || kind === 'material' || kind === 'part') {
            url += '&asset_kind=' + encodeURIComponent(kind);
        }
        if (subKey && (kind === 'prototype' || kind === '')) {
            url += '&subcategory_key=' + encodeURIComponent(subKey);
        }
        var keyword = ($('#bs-filter-q').val() || '').trim();
        if (keyword) url += '&q=' + encodeURIComponent(keyword);
        url += '&limit=' + encodeURIComponent(String(vendorStylesTabPageSize));
        url += '&offset=' + encodeURIComponent(String(vendorStylesTabOffset));
        return url;
    }

    function buildOfficialStyleDesignUrl(item) {
        if (!item || !item.id) return '/custom-product.html?tab=product-design';
        var url = '/custom-product.html?tab=product-design&prototype_asset_id=' + encodeURIComponent(item.id) + '&official=1';
        if (item.category_key) url += '&category_key=' + encodeURIComponent(item.category_key);
        if (item.subcategory_key) url += '&subcategory_key=' + encodeURIComponent(item.subcategory_key);
        return url;
    }

    function buildVendorStylesTabFetchUrl(mainKey, subKey) {
        if (!mainKey) return '';
        var url = '/api/vendor-assets/browse-prototypes?category_key=' + encodeURIComponent(mainKey);
        if (subKey) url += '&subcategory_key=' + encodeURIComponent(subKey);
        var mfrId = ($('#bs-manufacturer-id').val() || '').trim();
        if (mfrId) {
            url += '&manufacturer_id=' + encodeURIComponent(mfrId);
        }
        var keyword = ($('#bs-filter-q').val() || '').trim();
        var mfrName = (!mfrId) ? ($('#bs-manufacturer-name').val() || '').trim() : '';
        var searchQ = keyword || mfrName;
        if (searchQ) url += '&q=' + encodeURIComponent(searchQ);
        url += '&limit=' + encodeURIComponent(String(vendorStylesTabPageSize));
        url += '&offset=' + encodeURIComponent(String(vendorStylesTabOffset));
        return url;
    }

    function syncCategorySelectionFromKeys(mainKey, subKey) {
        mainKey = (mainKey || '').trim();
        subKey = (subKey || '').trim();
        if (!mainKey) return Promise.resolve();
        return ensureCatPickerReady().then(function () {
            if (typeof CustomProductCatPicker !== 'undefined' && typeof CustomProductCatPicker.setSelection === 'function') {
                CustomProductCatPicker.setSelection(mainKey, subKey);
            }
            syncCategoriesDataFromPicker();
            if (typeof updateVendorStylesCategorySummary === 'function') updateVendorStylesCategorySummary();
            if (typeof window.updateCategoryMobileBtnLabels === 'function') window.updateCategoryMobileBtnLabels();
        });
    }

    /** 分類以數位原型 DB 為準（link-tree）；卡片／URL 僅作 fallback */
    function syncCategoryFromPrototypeAsset(vendorAssetId, fallbackMain, fallbackSub) {
        vendorAssetId = (vendorAssetId || '').trim();
        fallbackMain = (fallbackMain || '').trim();
        fallbackSub = (fallbackSub || '').trim();
        if (!vendorAssetId) {
            if (fallbackMain) return syncCategorySelectionFromKeys(fallbackMain, fallbackSub);
            return Promise.resolve();
        }
        return fetch('/api/vendor-assets/' + encodeURIComponent(vendorAssetId) + '/link-tree', { cache: 'no-store' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                var p = data && data.prototype;
                var mainCat = ((p && p.category_key) || fallbackMain || '').trim();
                var subCat = ((p && p.subcategory_key) || fallbackSub || '').trim();
                if (mainCat) return syncCategorySelectionFromKeys(mainCat, subCat);
            })
            .catch(function () {
                if (fallbackMain) return syncCategorySelectionFromKeys(fallbackMain, fallbackSub);
            });
    }

    function buildVendorStyleDesignUrl(item) {
        if (!item || !item.id) return '/custom-product.html?tab=product-design';
        var Share = window.VendorAssetShareUrls;
        if (Share && Share.buildShareDesignPath) return Share.buildShareDesignPath(item);
        var url = '/custom-product.html?tab=product-design&prototype_asset_id=' + encodeURIComponent(item.id);
        if (item.manufacturer_id) url += '&manufacturer_id=' + encodeURIComponent(item.manufacturer_id);
        if (item.category_key) url += '&category_key=' + encodeURIComponent(item.category_key);
        if (item.subcategory_key) url += '&subcategory_key=' + encodeURIComponent(item.subcategory_key);
        return url;
    }

    function vendorStyleItemImageItems(item) {
        if (!item) return [];
        if (item.image_items && item.image_items.length) {
            return item.image_items.filter(function (it) { return it && it.url; });
        }
        var urls = (item.image_urls && item.image_urls.length) ? item.image_urls.filter(Boolean)
            : (item.image_url ? [item.image_url] : []);
        return urls.map(function (u, idx) {
            return { url: u, label: '', sort_order: idx, is_cover: idx === 0 };
        });
    }

    function isAutoStorageImageLabel(label, title) {
        var lab = String(label || '').trim();
        if (!lab) return true;
        var tit = String(title || '').trim();
        if (tit && lab === tit) return true;
        if (/^\d{10,}-[a-f0-9]{6,}/i.test(lab)) return true;
        if (/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(lab)) return true;
        return false;
    }

    function buildVendorStyleBrowseCardHtml(item, opts) {
        opts = opts || {};
        var official = opts.official === true || item.official === true;
        var imageItems = vendorStyleItemImageItems(item);
        var imageUrls = imageItems.map(function (it) { return it.url; }).filter(Boolean);
        var imgUrl = (imageUrls[0] || item.image_url || '').replace(/"/g, '&quot;');
        var imageUrlsJson = JSON.stringify(imageUrls).replace(/"/g, '&quot;');
        var imageItemsJson = JSON.stringify(imageItems).replace(/"/g, '&quot;');
        var title = (item.title || '').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        var mfrName = official
            ? tr('customProduct.refSlotPickOfficial', '官方版型').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
            : vendorItemManufacturerName(item).replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        var mfrLogo = official ? '' : vendorMfrLogoHtml(item.manufacturer_logo_url, 'vendor-asset-mfr-logo');
        var profileUrl = official ? '#' : (item.manufacturer_profile_url || '#').replace(/"/g, '&quot;');
        var designUrl = (official ? buildOfficialStyleDesignUrl(item) : buildVendorStyleDesignUrl(item)).replace(/"/g, '&quot;');
        var returnTo = encodeURIComponent('/custom-product.html?tab=product-design');
        var guidePath = '';
        if (window.VendorAssetShareUrls && window.VendorAssetShareUrls.buildShareGuidePath) {
            guidePath = window.VendorAssetShareUrls.buildShareGuidePath(item, { returnTo: '/custom-product.html?tab=product-design' });
        }
        var guideUrl = (guidePath || (item.match_guide_url
            ? (item.match_guide_url + (item.match_guide_url.indexOf('return_to=') >= 0 ? '' : ('&return_to=' + returnTo)))
            : ('/product-tree.html?prototype_asset_id=' + encodeURIComponent(item.id || '') + '&return_to=' + returnTo))).replace(/"/g, '&quot;');
        var assetKind = (item.asset_kind || 'prototype').toLowerCase();
        var selectLbl = (official && assetKind !== 'prototype'
            ? tr('customProduct.officialAddAsRef', '加入參考圖')
            : (tr('browseStyles.selectForDesign', '用此款進行設計'))).replace(/</g, '&lt;');
        var guideLbl = (tr('browseStyles.viewMatchGuide', '看可搭配')).replace(/</g, '&lt;');
        var linkCount = item.link_count != null ? Number(item.link_count) : (Number(item.material_count || 0) + Number(item.part_count || 0));
        var hasLinks = linkCount > 0;
        var linkHint = hasLinks
            ? '<span class="badge bg-light text-secondary border mb-1">' +
            (tr('browseStyles.linkCountBadge', '可搭配 {n} 項')).replace('{n}', String(linkCount)).replace(/</g, '&lt;') + '</span> '
            : '';
        var zoomTitle = (tr('customProduct.zoomImage', '放大預覽')).replace(/"/g, '&quot;');
        var pickHint = (official
            ? tr('customProduct.vendorStyleBrowsePickHintOfficial', '單擊放大預覽；按「加入參考圖」帶入設計')
            : tr('customProduct.vendorStyleBrowsePickHint', '單擊放大預覽；按「用此款進行設計」帶入參考圖')).replace(/"/g, '&quot;');
        var multiBadge = imageUrls.length > 1
            ? '<span class="badge bg-dark position-absolute top-0 start-0 m-1" style="z-index:2;font-size:.65rem">' +
            imageUrls.length + ' ' + (tr('customProduct.imageCountUnit', '張')) + '</span>' : '';
        var thumb = imgUrl
            ? '<div class="bs-card-thumb-wrap position-relative" title="' + pickHint + '">' + multiBadge +
            '<button type="button" class="vendor-asset-zoom-btn" title="' + zoomTitle + '" aria-label="' + zoomTitle + '"><i class="bi bi-zoom-in"></i></button>' +
            '<div class="bs-card-thumb-link" role="button" tabindex="0" title="' + pickHint + '" data-prototype-id="' +
            escAttr(item.id || '') + '"><img src="' + imgUrl + '" alt="" class="bs-card-thumb-img" loading="lazy"></div></div>'
            : '<div class="bs-card-thumb-placeholder"><i class="bi bi-image fs-2"></i></div>';
        var coverLabel = (imageItems[0] && imageItems[0].label) ? String(imageItems[0].label).trim() : '';
        var coverLabelHtml = (coverLabel && !isAutoStorageImageLabel(coverLabel, item.title || ''))
            ? '<div class="small text-muted text-truncate" title="' + escAttr(coverLabel) + '">' +
            coverLabel.replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</div>' : '';
        var selectBtn = '<a href="' + designUrl + '" class="btn btn-sm btn-primary w-100 bs-btn-select-design" data-prototype-id="' +
            escAttr(item.id || '') + '">' + selectLbl + '</a>';
        var guideBtn = hasLinks
            ? '<a href="' + guideUrl + '" class="btn btn-sm btn-outline-secondary w-100">' + guideLbl + '</a>'
            : '';
        var kindBadge = '';
        if (official) {
            if (assetKind === 'material') {
                kindBadge = '<span class="badge bg-success-subtle text-success border mb-1">' + (tr('customProduct.assetKindMaterial', '材料')) + '</span> ';
            } else if (assetKind === 'part') {
                kindBadge = '<span class="badge bg-warning-subtle text-warning border mb-1">' + (tr('customProduct.assetKindPart', '配件／零件')) + '</span> ';
            } else {
                kindBadge = '<span class="badge bg-primary-subtle text-primary border mb-1">' + (tr('customProduct.assetKindPrototype', '數位原型')) + '</span> ';
            }
        }
        var customLevelBadges = '';
        if (item.customization_levels && item.customization_levels.length) {
            customLevelBadges = item.customization_levels.map(function (lv) {
                var label = customizationLevelLabel(lv);
                var safe = String(label).replace(/</g, '&lt;').replace(/>/g, '&gt;');
                return '<span class="badge bg-primary-subtle text-primary border me-1 mb-1" style="font-size:.7rem">' + safe + '</span>';
            }).join('');
        }
        // 工藝能力標籤
        var capabilityBadges = '';
        if (item.capabilities && item.capabilities.length) {
            var capNames = item.capabilities.slice(0, 3).map(function (c) { return c.name; });
            if (capNames.length) {
                capabilityBadges = capNames.map(function (name) {
                    var safe = String(name).replace(/</g, '&lt;').replace(/>/g, '&gt;');
                    var capTitle = tr('baseModels.executableCrafts', '可執行工藝').replace(/"/g, '&quot;');
                    return '<span class="badge bg-secondary-subtle text-secondary border me-1 mb-1" style="font-size:.7rem" title="' + capTitle + '">' + safe + '</span>';
                }).join('');
                if (item.capabilities.length > 3) {
                    capabilityBadges += '<span class="badge bg-secondary-subtle text-secondary border mb-1" style="font-size:.7rem">+' + (item.capabilities.length - 3) + '</span>';
                }
            }
        }
        var mfrRow = official
            ? '<div class="small text-muted text-truncate">' + mfrName + '</div>'
            : ('<div class="d-flex align-items-center gap-1">' + mfrLogo +
            '<a href="' + profileUrl + '" class="small text-primary text-decoration-none text-truncate" target="_blank" rel="noopener" title="' + mfrName + '">' + mfrName + '</a></div>');
        var comboFromCard = parseMaterialComboFromItem(item);
        var comboAttr = comboFromCard ? (' data-material-combo="' + escAttr(JSON.stringify(comboFromCard)) + '"') : '';
        return '<article class="bs-card h-100 d-flex flex-column"' +
            (official ? ' data-official="1"' : '') +
            ' data-vendor-asset-id="' + escAttr(item.id || '') + '"' +
            ' data-image-url="' + imgUrl + '"' +
            ' data-image-urls="' + imageUrlsJson + '"' +
            ' data-image-items="' + imageItemsJson + '"' +
            ' data-title="' + title + '"' +
            ' data-manufacturer-id="' + (official ? '' : escAttr(item.manufacturer_id || '')) + '"' +
            ' data-manufacturer-name="' + mfrName + '"' +
            ' data-asset-kind="' + escAttr(assetKind) + '"' +
            ' data-category-key="' + escAttr(item.category_key || '') + '"' +
            ' data-subcategory-key="' + escAttr(item.subcategory_key || '') + '"' +
            ' data-customization-levels="' + escAttr(JSON.stringify(item.customization_levels || [])) + '"' +
            ' data-capabilities="' + escAttr(JSON.stringify(item.capabilities || [])) + '"' + comboAttr + '>' +
            thumb +
            '<div class="bs-card-body p-2 flex-grow-1">' +
            kindBadge +
            linkHint +
            '<div class="fw-semibold small text-truncate mb-1" title="' + title + '">' + title + '</div>' +
            coverLabelHtml +
            (customLevelBadges ? '<div class="mb-1">' + customLevelBadges + '</div>' : '') +
            (capabilityBadges ? '<div class="mb-1">' + capabilityBadges + '</div>' : '') +
            mfrRow + '</div>' +
            '<div class="p-2 pt-0 bs-card-actions d-grid gap-1">' + guideBtn + selectBtn + '</div></article>';
    }

    function importOfficialStyleFromItem(item) {
        if (!item || !item.id) return Promise.resolve();
        
        var assetId = String(item.id).trim();
        var kind = (item.asset_kind || 'prototype').trim().toLowerCase();
        var comboFromItem = parseMaterialComboFromItem(item);
        var targetKey = comboFromItem ? 'material' : (kind === 'material' ? 'material' : (kind === 'part' ? 'part' : 'prototype'));
        var title = (item.title || '').trim();
        var catKey = (item.category_key || '').trim();
        var subKey = (item.subcategory_key || '').trim();
        var imageItems = vendorStyleItemImageItems(item).filter(function (it) { return it && it.url; });
        var selectableItems = filterSelectableVendorImageItems(imageItems);
        if (!selectableItems.length) {
            alert(tr('customProduct.prototypeNoSelectableAngles', '此原型沒有可引用的角度圖（皆設為僅展示，或已全部加入）。'));
            return Promise.resolve();
        }
        var baseMeta = {
            vendor_asset_id: assetId || null,
            manufacturer_id: null,
            manufacturer_name: tr('customProduct.refSlotPickOfficial', '官方版型'),
            official: true,
            title: title,
            image_url: selectableItems[0].url,
            asset_kind: kind === 'material' || kind === 'part' ? kind : 'prototype',
            category_key: catKey || null,
            subcategory_key: subKey || null,
            customization_levels: Array.isArray(item.customization_levels)
                ? item.customization_levels
                : parseCustomizationLevelsClient(item.customization_levels),
            capabilities: item.capabilities || [],
            min_order_quantity: item.min_order_quantity != null ? item.min_order_quantity : null
        };
        if (comboFromItem) baseMeta.material_combo = comboFromItem;
        var cap = vendorImportCapacity(targetKey);
        if (cap.maxAdd <= 0) {
            alert(refSlotsFullMessage());
            return Promise.resolve();
        }
        if (targetKey === 'prototype') clearRefSlot('prototype');
        refIntentActiveTab = targetKey;
        function finish() {
            if (targetKey === 'prototype' && catKey) {
                return syncCategorySelectionFromKeys(catKey, subKey).then(function () {
                    showBootstrapTab(document.getElementById('tab-product-design'));
                    renderIntentSlots();
                });
            }
            showBootstrapTab(document.getElementById('tab-product-design'));
            renderIntentSlots();
            return Promise.resolve();
        }
        if (selectableItems.length === 1 && imageItems.length === 1) {
            return fetchUrlAsDataUrl(selectableItems[0].url).then(function (dataUrl) {
                if (!dataUrl) return;
                addRefImageToSlot(targetKey, dataUrl, Object.assign({}, baseMeta, {
                    image_label: (selectableItems[0].label || '').trim(),
                    gallery_label: (selectableItems[0].label || '').trim() || undefined
                }));
                return finish();
            }).catch(function () {
                alert(tr('customProduct.loadFailed', '讀取圖片失敗'));
            });
        }
        openVendorAssetImagePickModal({
            imageItems: imageItems,
            maxSelect: Math.min(cap.maxAdd, selectableItems.length),
            targetKey: targetKey,
            baseMeta: baseMeta,
            pickerModalEl: null,
            assetTitle: title
        });
        showBootstrapTab(document.getElementById('tab-product-design'));
        return Promise.resolve();
    }

    function importOfficialStyleFromBrowseCard($card) {
        if (!$card || !$card.length) return;
        var imageItems = [];
        try {
            imageItems = JSON.parse(($card.attr('data-image-items') || '[]').replace(/&quot;/g, '"'));
        } catch (e) { imageItems = []; }
        if (!imageItems.length) {
            var u = ($card.attr('data-image-url') || '').trim();
            if (u) imageItems = [{ url: u, label: '' }];
        }
        var customization_levels = [];
        try {
            customization_levels = JSON.parse($card.attr('data-customization-levels') || '[]');
        } catch (e) { customization_levels = []; }
        var capabilities = [];
        try {
            capabilities = JSON.parse($card.attr('data-capabilities') || '[]');
        } catch (e) { capabilities = []; }
        importOfficialStyleFromItem({
            id: ($card.attr('data-vendor-asset-id') || '').trim(),
            asset_kind: ($card.attr('data-asset-kind') || 'prototype').trim(),
            title: ($card.attr('data-title') || '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim(),
            category_key: ($card.attr('data-category-key') || '').trim(),
            subcategory_key: ($card.attr('data-subcategory-key') || '').trim(),
            image_items: imageItems,
            customization_levels: customization_levels,
            capabilities: capabilities
        });
    }

    function bindVendorStyleBrowseCardClicks($grid) {
        if (!$grid || !$grid.length) return;
        $grid.find('.vendor-asset-zoom-btn').off('click.bsCardZoom').on('click.bsCardZoom', function (e) {
            e.preventDefault();
            e.stopPropagation();
            openVendorAssetCardLightbox($(this).closest('.bs-card'));
        });
        $grid.find('.bs-card-thumb-link, .bs-card-thumb-img').off('click.bsCardZoom keydown.bsCardZoom').on('click.bsCardZoom keydown.bsCardZoom', function (e) {
            if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
            if (e.type === 'keydown') e.preventDefault();
            if (e.type === 'click' && (e.detail > 1 || e.defaultPrevented)) return;
            if ($(e.target).closest('.vendor-asset-zoom-btn').length) return;
            e.preventDefault();
            e.stopPropagation();
            openVendorAssetCardLightbox($(this).closest('.bs-card'));
        });
        $grid.find('.bs-btn-select-design').off('click.officialPick').on('click.officialPick', function (e) {
            var $card = $(this).closest('.bs-card');
            if ($card.attr('data-official') !== '1') return;
            e.preventDefault();
            e.stopPropagation();
            importOfficialStyleFromBrowseCard($card);
        });
    }

    function escAttr(s) {
        return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    }

    var vendorStylesTabOffset = 0;
    var vendorStylesTabPageSize = 24;
    var vendorStylesTabLoadSeq = 0;
    var vendorStylesMfrSuggestTimer = null;

    function hideBsManufacturerSuggest() {
        $('#bs-manufacturer-suggest').addClass('d-none').empty();
    }

    function fetchBsManufacturerSuggest(q) {
        var mainKey = ($('#imageCategoryMainSelect').val() || '').trim();
        if (!mainKey) return;
        var subKey = ($('#imageCategorySubSelect').val() || '').trim();
        var url = '/api/manufacturers?category_key=' + encodeURIComponent(mainKey) +
            '&q=' + encodeURIComponent(q) + '&per_page=15';
        if (subKey) url += '&subcategory_key=' + encodeURIComponent(subKey);
        var bsMfrLang = (window.i18n && typeof window.i18n.getLang === 'function') ? window.i18n.getLang() : '';
        if (bsMfrLang) url += '&lang=' + encodeURIComponent(bsMfrLang);
        fetch(url).then(function (r) { return r.json(); }).then(function (data) {
            var list = (data && data.manufacturers) ? data.manufacturers : [];
            var $box = $('#bs-manufacturer-suggest');
            if (!$box.length) return;
            if (!list.length) {
                hideBsManufacturerSuggest();
                return;
            }
            var html = list.map(function (m) {
                var name = (m.name || '').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
                var id = (m.id || '').toString().replace(/"/g, '&quot;');
                var logo = vendorMfrLogoHtml(m.logo_url, 'vendor-mfr-suggest-logo');
                return '<button type="button" class="list-group-item list-group-item-action vendor-mfr-suggest-item" role="option"' +
                    ' data-mfr-id="' + id + '" data-mfr-name="' + name + '">' + logo +
                    '<span class="text-truncate">' + name + '</span></button>';
            }).join('');
            $box.html(html).removeClass('d-none');
        }).catch(function () { hideBsManufacturerSuggest(); });
    }

    function updateVendorStylesCategorySummary() {
        syncCategoriesDataFromPicker();
        var $box = $('#bs-category-summary');
        if (!$box.length) return;
        var mainKey = ($('#imageCategoryMainSelect').val() || '').trim();
        var subKey = ($('#imageCategorySubSelect').val() || '').trim();
        if (!mainKey) {
            $box.addClass('d-none');
            return;
        }
        var cat = categoriesData.find(function (c) { return String(c.key) === String(mainKey); });
        var sub = cat && cat.subcategories
            ? cat.subcategories.find(function (s) { return String(s.key) === String(subKey); })
            : null;
        var mainLbl = categoryLabelForKey(mainKey, cat ? cat.name : mainKey);
        var subLbl = subKey ? categoryLabelForKey(subKey, sub ? sub.name : subKey) : '—';
        if (isVendorStylesOfficialMode()) {
            var ok = ($('#bs-official-asset-kind').val() || '').trim();
            if (ok === 'material' || ok === 'part') {
                subLbl = tr('customProduct.categorySubN/aForKind', '—（此類型不套用）');
            }
        }
        $('#bs-cat-main-label').text(mainLbl);
        $('#bs-cat-sub-label').text(subLbl);
        syncVendorStylesBrowseModeUi();
        $box.removeClass('d-none');
        if (typeof window.updateCategoryMobileBtnLabels === 'function') {
            window.updateCategoryMobileBtnLabels();
        }
    }

    function renderVendorStylesGridItems(items, officialMode, resData) {
        var $grid = $('#bs-grid');
        var $empty = $('#bs-empty');
        if (!$grid.length) return;
        $grid.empty();
        if (!items.length) {
            $grid.addClass('d-none');
            if ($empty.length) {
                $empty.removeClass('d-none');
                var $p = $empty.find('p');
                if ($p.length) {
                    $p.text(officialMode
                        ? (tr('customProduct.officialStylesEmpty', '此分類尚無已上架的官方版型。請改分類，或請管理員至後台「官方版型庫」上傳。'))
                        : (tr('browseStyles.empty', '此條件下尚無「已公開」的數位原型。請確認廠商素材庫已勾選公開，且主／子分類與上傳時一致。')));
                }
            }
            renderVendorStylesTabPager(0);
            return;
        }
        $empty.addClass('d-none');
        $grid.removeClass('d-none');
        items.forEach(function (item) {
            $grid.append(buildVendorStyleBrowseCardHtml(item, { official: officialMode }));
        });
        bindVendorStyleBrowseCardClicks($grid);
        renderVendorStylesTabPager((resData && resData.total != null) ? Number(resData.total) : items.length);
    }

    function loadVendorStylesTabList() {
        if (!$('#panel-vendor-styles').length) return;
        updateVendorStylesCategorySummary();
        var mainKey = ($('#imageCategoryMainSelect').val() || '').trim();
        var $loading = $('#bs-loading');
        var $empty = $('#bs-empty');
        var $grid = $('#bs-grid');
        var $alert = $('#bs-alert');
        if (!mainKey) {
            if ($loading.length) $loading.addClass('d-none');
            if ($grid.length) $grid.addClass('d-none');
            if ($empty.length) {
                $empty.removeClass('d-none');
                var $p = $empty.find('p');
                if ($p.length) {
                    var pickMsg = (window.matchMedia('(max-width: 768px)').matches)
                        ? (tr('customProduct.vendorStylesPickCategoryMobile', '請點上方「分類」選擇主分類與子分類。'))
                        : (tr('customProduct.vendorStylesPickCategoryFirst', '請先到「設計稿」Tab 選擇主分類與子分類。'));
                    $p.text(pickMsg);
                }
            }
            return;
        }
        var subKey = ($('#imageCategorySubSelect').val() || '').trim();
        var subForApi = '';
        var url = '';
        var officialMode = isVendorStylesOfficialMode();
        if (officialMode) {
            var kind = ($('#bs-official-asset-kind').val() || '').trim();
            if (kind === 'prototype') {
                subForApi = subKey;
                if (!subForApi) {
                    var catOff = categoriesData.find(function (c) { return String(c.key) === String(mainKey); });
                    if (catOff && catOff.subcategories && catOff.subcategories.length) {
                        if ($loading.length) $loading.addClass('d-none');
                        if ($grid.length) $grid.addClass('d-none');
                        if ($empty.length) {
                            $empty.removeClass('d-none');
                            $empty.find('p').text(tr('customProduct.vendorStylesPickSubcategory', '請選擇子分類（點上方「分類」）。'));
                        }
                        return;
                    }
                }
            } else if (!kind) {
                subForApi = subKey;
            }
            url = buildOfficialStylesFetchUrl(mainKey, subForApi, kind);
        } else {
            subForApi = pickerSubcategoryAppliesToAssetKind('prototype') ? subKey : '';
            if (pickerSubcategoryAppliesToAssetKind('prototype') && !subForApi) {
                var cat = categoriesData.find(function (c) { return String(c.key) === String(mainKey); });
                if (cat && cat.subcategories && cat.subcategories.length) {
                    if ($loading.length) $loading.addClass('d-none');
                    if ($grid.length) $grid.addClass('d-none');
                    if ($empty.length) {
                        $empty.removeClass('d-none');
                        $empty.find('p').text(tr('customProduct.vendorStylesPickSubcategory', '請選擇子分類（點上方「分類」）。'));
                    }
                    return;
                }
            }
            url = buildVendorStylesTabFetchUrl(mainKey, subForApi);
        }
        if (!url) return;
        var seq = ++vendorStylesTabLoadSeq;
        if ($loading.length) $loading.removeClass('d-none');
        if ($alert.length) $alert.addClass('d-none');
        if ($empty.length) $empty.addClass('d-none');
        var fetchOpts = { cache: 'no-store' };
        var fetchPromise = (!officialMode && typeof window.AuthService !== 'undefined' && typeof window.AuthService.getSession === 'function')
            ? window.AuthService.getSession().then(function (session) {
                if (session && session.access_token) {
                    fetchOpts.headers = { Authorization: 'Bearer ' + session.access_token };
                }
                return fetch(url, fetchOpts);
            })
            : fetch(url, fetchOpts);
        fetchPromise.then(function (r) {
            return r.json().then(function (data) { return { ok: r.ok, data: data || {} }; });
        }).then(function (res) {
            if (seq !== vendorStylesTabLoadSeq) return;
            if ($loading.length) $loading.addClass('d-none');
            if (!res.ok) {
                if ($alert.length) {
                    $alert.removeClass('d-none').text(res.data.error || res.data.message || (tr('customProduct.loadFailed', '載入失敗')));
                }
                return;
            }
            var items = (res.data && res.data.items) ? res.data.items : [];
            if (officialMode) {
                items = items.map(function (it) { return Object.assign({}, it, { official: true, manufacturer_id: null }); });
            } else {
                items = attachManufacturerLogosToItems(items, (res.data && res.data.manufacturers) ? res.data.manufacturers : []);
                var needsMfrEnrich = items.some(function (it) {
                    return isGenericVendorDisplayName(vendorItemManufacturerName(it));
                });
                if (needsMfrEnrich) {
                    return enrichVendorAssetItemsManufacturerNames(items).then(function (enriched) {
                        renderVendorStylesGridItems(enriched, officialMode, res.data);
                    });
                }
                items = items.filter(function (it) {
                    return (it.asset_kind || 'prototype').toLowerCase() === 'prototype';
                });
            }
            renderVendorStylesGridItems(items, officialMode, res.data);
        }).catch(function () {
            if (seq !== vendorStylesTabLoadSeq) return;
            if ($loading.length) $loading.addClass('d-none');
            if ($empty.length) {
                $empty.removeClass('d-none');
                $empty.find('p').text(tr('customProduct.loadFailed', '載入失敗'));
            }
        });
    }
    window.loadVendorStylesTabList = loadVendorStylesTabList;

    function renderVendorStylesTabPager(total) {
        var $nav = $('#bs-pager');
        if (!$nav.length) return;
        if (!Number.isFinite(total) || total <= vendorStylesTabPageSize) {
            $nav.addClass('d-none').empty();
            return;
        }
        $nav.removeClass('d-none');
        var page = Math.floor(vendorStylesTabOffset / vendorStylesTabPageSize) + 1;
        var pages = Math.max(1, Math.ceil(total / vendorStylesTabPageSize));
        $nav.html(
            '<button type="button" class="btn btn-sm btn-outline-secondary" id="bs-pager-prev"' + (vendorStylesTabOffset <= 0 ? ' disabled' : '') + '>' +
            (tr('browseStyles.prevPage', '上一頁')) + '</button>' +
            '<span class="align-self-center small text-muted px-2">' + page + ' / ' + pages + '</span>' +
            '<button type="button" class="btn btn-sm btn-outline-secondary" id="bs-pager-next"' +
            (vendorStylesTabOffset + vendorStylesTabPageSize >= total ? ' disabled' : '') + '>' +
            (tr('browseStyles.nextPage', '下一頁')) + '</button>'
        );
    }

    $(document).on('input', '#bs-manufacturer-name', function () {
        $('#bs-manufacturer-id').val('');
        var q = ($(this).val() || '').trim();
        clearTimeout(vendorStylesMfrSuggestTimer);
        vendorStylesMfrSuggestTimer = setTimeout(function () {
            if (q.length >= 1) fetchBsManufacturerSuggest(q);
            else hideBsManufacturerSuggest();
            vendorStylesTabOffset = 0;
            loadVendorStylesTabList();
        }, 320);
    });

    $(document).on('mousedown', '#bs-manufacturer-suggest .vendor-mfr-suggest-item', function (e) {
        e.preventDefault();
        var id = ($(this).attr('data-mfr-id') || '').trim();
        var name = ($(this).attr('data-mfr-name') || '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
        $('#bs-manufacturer-id').val(id);
        $('#bs-manufacturer-name').val(name);
        hideBsManufacturerSuggest();
        vendorStylesTabOffset = 0;
        loadVendorStylesTabList();
    });

    $(document).on('blur', '#bs-manufacturer-name', function () {
        setTimeout(hideBsManufacturerSuggest, 180);
    });

    $(document).on('input', '#bs-filter-q', function () {
        clearTimeout(vendorStylesMfrSuggestTimer);
        vendorStylesMfrSuggestTimer = setTimeout(function () {
            vendorStylesTabOffset = 0;
            loadVendorStylesTabList();
        }, 400);
    });

    $(document).on('click', '#bs-mode-vendor, #bs-mode-official', function () {
        var mode = ($(this).attr('data-bs-browse-mode') || 'vendor').trim();
        setVendorStylesBrowseMode(mode);
        if (isVendorStylesTabActive()) updateUrlForTab('vendor-styles', false);
        loadVendorStylesTabList();
    });

    $(document).on('change', '#bs-official-asset-kind', function () {
        vendorStylesTabOffset = 0;
        loadVendorStylesTabList();
    });

    $(document).on('click', '#bs-pager-prev', function () {
        vendorStylesTabOffset = Math.max(0, vendorStylesTabOffset - vendorStylesTabPageSize);
        loadVendorStylesTabList();
    });
    $(document).on('click', '#bs-pager-next', function () {
        vendorStylesTabOffset += vendorStylesTabPageSize;
        loadVendorStylesTabList();
    });

    $(document).on('click', '#bs-go-set-category', function () {
        if (typeof window.matchdoOpenCategorySheet === 'function') {
            window.matchdoOpenCategorySheet();
            return;
        }
        var tabEl = document.getElementById('tab-product-design');
        showBootstrapTab(tabEl);
    });

    function syncCategoryKeysToUrl() {
        try {
            var mainKey = ($('#imageCategoryMainSelect').val() || '').trim();
            var subKey = ($('#imageCategorySubSelect').val() || '').trim();
            var base = window.location.pathname || '/custom-product.html';
            var params = new URLSearchParams(window.location.search);
            if (mainKey) params.set('category_key', mainKey);
            else params.delete('category_key');
            if (subKey) params.set('subcategory_key', subKey);
            else params.delete('subcategory_key');
            var q = params.toString();
            var url = q ? base + '?' + q : base;
            if (window.history && window.history.replaceState) {
                window.history.replaceState(window.history.state || {}, '', url);
            }
        } catch (e) { /* ignore */ }
    }

    document.addEventListener('matchdo:categoryChanged', function () {
        syncCategoriesDataFromPicker();
        syncCategoryKeysToUrl();
        vendorStylesTabOffset = 0;
        updateVendorStylesCategorySummary();
        if (isVendorStylesTabActive()) {
            loadVendorStylesTabList();
        }
        if (typeof window.__renderIntentSlots === 'function') {
            window.__renderIntentSlots();
        }
    });

    (function initVendorStylesTabFromUrl() {
        var params = new URLSearchParams(window.location.search);
        if (params.get('tab') === 'vendor-styles') {
            setTimeout(loadVendorStylesTabList, 50);
        }
    })();

    $('#vendorAssetsManufacturerName').on('input', function () {
        var $cell = $('.vendor-picker-mfr-name-cell');
        if ($cell.hasClass('d-none')) return;
        $('#vendorAssetsManufacturerId').val('');
        var q = ($(this).val() || '').trim();
        clearTimeout(vendorMfrSuggestTimer);
        vendorMfrSuggestTimer = setTimeout(function () {
            if (q.length >= 1) fetchVendorManufacturerSuggest(q);
            else hideVendorManufacturerSuggest();
            applyVendorManufacturerFilterFromInput();
        }, 320);
    });

    $(document).on('mousedown', '#vendorAssetsPickerModal .vendor-mfr-suggest-item', function (e) {
        e.preventDefault();
        var id = ($(this).attr('data-mfr-id') || '').trim();
        var name = ($(this).attr('data-mfr-name') || '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
        $('#vendorAssetsManufacturerId').val(id);
        $('#vendorAssetsManufacturerName').val(name);
        hideVendorManufacturerSuggest();
        vendorPickerOffset = 0;
        loadVendorAssetsPickerList();
    });

    $(document).on('blur', '#vendorAssetsManufacturerName', function () {
        setTimeout(function () { hideVendorManufacturerSuggest(); }, 180);
    });

    $('#vendorAssetsClearFilter').on('click', function () {
        resetVendorAssetFilters();
        vendorPickerOffset = 0;
        loadVendorAssetsPickerList();
    });

    $('#vendorAssetsApplyFilter').on('click', function () {
        vendorPickerOffset = 0;
        loadVendorAssetsPickerList();
    });

    $(document).on('click', '#vendorAssetsPickerModal .vendor-picker-page-size-btn', function () {
        var n = parseInt($(this).attr('data-size'), 10);
        if (n !== 12 && n !== 24 && n !== 48) return;
        setVendorPickerPageSize(n);
        vendorPickerOffset = 0;
        loadVendorAssetsPickerList();
    });
    $('#vendorAssetsListPrev').on('click', function () {
        vendorPickerOffset = Math.max(0, vendorPickerOffset - vendorPickerPageSize);
        loadVendorAssetsPickerList();
    });
    $('#vendorAssetsListNext').on('click', function () {
        vendorPickerOffset += vendorPickerPageSize;
        loadVendorAssetsPickerList();
    });

    // 從廠商素材庫選擇：依設計當下主分類載入（可由各意圖插槽呼叫）
    $('#btnRefFromVendorAssets').on('click', function () {
        openCategoryVendorPicker(null);
    });

    // 從此廠商版型：跳轉到廠商版型 tab（取代 modal）
    $('#btnRefFromThisVendorAssets').on('click', function () {
        if (!refVendorMfrId) return;
        navigateToVendorStylesTab();
    });

    // AI 生成圖片：必選圖內容分類，後端依選中的 key 組合提示詞 + 使用者描述
    // 防止手機雙擊／連點導致多個生成請求同時進行
    var isGenerateInProgress = false;
    function syncGenerateImageButtonLabel() {
        var $btn = $('#generateImageBtn');
        if (!$btn.length || isGenerateInProgress || $btn.prop('disabled')) return;
        $btn.html('<i class="fas fa-wand-magic-sparkles me-2"></i><span>' + escapeHtmlText(tr('customProduct.generate', '建立設計稿')) + '</span>');
    }
    var designPagePointsHints = {
        textToImage: null,
        imageToImage: null,
        officialImageToImage: null,
        designToPhysical: null,
        sceneSimulate: null,
        patternExtract: null,
        patternExtractPerExtra: null,
        loaded: false,
        loading: false
    };
    function readPointsInfoField(data, key) {
        if (!data || data[key] == null || data[key] === '') return null;
        var n = parseInt(data[key], 10);
        return isNaN(n) ? null : n;
    }
    function referenceSourcesIncludeOfficial(sources) {
        if (!Array.isArray(sources)) return false;
        return sources.some(function (s) { return s && s.official === true; });
    }
    function estimateGeneratePointsForDisplay() {
        var payload = collectReferencePayload();
        var hasRefs = payload.referenceImages.length > 0;
        if (!hasRefs) return designPagePointsHints.textToImage;
        if (referenceSourcesIncludeOfficial(payload.referenceSources)) return designPagePointsHints.officialImageToImage;
        return designPagePointsHints.imageToImage;
    }
    function updateGeneratePointsDisplay() {
        var $el = $('#generatePointsDisplay');
        if (!$el.length) return;
        var textPts = designPagePointsHints.textToImage;
        var imgPts = designPagePointsHints.imageToImage;
        var officialPts = designPagePointsHints.officialImageToImage;
        if (textPts == null || imgPts == null || officialPts == null) {
            $el.text('…');
            return;
        }
        var about = tf('customProduct.generatePointsAbout', '無參考圖 {text} 點／有參考圖 {img} 點／官方版型 {official} 點', {
            text: String(textPts),
            img: String(imgPts),
            official: String(officialPts)
        });
        var n = estimateGeneratePointsForDisplay();
        if (n == null) {
            $el.text(about).attr('title', about);
            return;
        }
        var thisRun = tf('customProduct.generatePointsThisRun', '本次約 {n} 點', { n: String(n) });
        $el.text(about + ' · ' + thisRun).attr('title', about);
    }
    function updateDesignToPhysicalPointsDisplay() {
        var $el = $('#designToPhysicalPointsDisplay');
        if (!$el.length) return;
        var n = designPagePointsHints.designToPhysical;
        if (n == null) {
            $el.text('…');
            return;
        }
        $el.text(tf('customProduct.designToPhysicalPoints', '{n} 點／次', { n: String(n) }));
    }
    function updateSceneSimPointsDisplay() {
        var $el = $('#sceneSimPointsDisplay');
        if (!$el.length) return;
        var n = designPagePointsHints.sceneSimulate;
        if (n == null) {
            $el.text('…').attr('title', '');
            return;
        }
        var nStr = String(n);
        var about = tf('customProduct.sceneSimPointsAbout', '約 {n} 點', { n: nStr });
        var tip = tf('customProduct.sceneSimPointsTooltip', '每次約 {n} 點', { n: nStr });
        $el.text(about).attr('title', tip);
    }
    function ensureDesignPagePointsHints() {
        if (designPagePointsHints.loaded || designPagePointsHints.loading) return Promise.resolve();
        designPagePointsHints.loading = true;
        return fetch('/api/points-info', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (data) {
            designPagePointsHints.textToImage = readPointsInfoField(data, 'points_text_to_image');
            designPagePointsHints.imageToImage = readPointsInfoField(data, 'points_image_to_image');
            designPagePointsHints.officialImageToImage = readPointsInfoField(data, 'points_official_image_to_image');
            designPagePointsHints.designToPhysical = readPointsInfoField(data, 'points_design_to_physical');
            designPagePointsHints.sceneSimulate = readPointsInfoField(data, 'points_scene_simulate');
            designPagePointsHints.patternExtract = readPointsInfoField(data, 'points_pattern_extract');
            designPagePointsHints.patternExtractPerExtra = readPointsInfoField(data, 'points_pattern_extract_per_extra_mp');
            designPagePointsHints.loaded = true;
        }).catch(function () { /* 沒讀到就不顯示猜的數字 */ }).finally(function () {
            designPagePointsHints.loading = false;
            updateGeneratePointsDisplay();
            updateDesignToPhysicalPointsDisplay();
            updateSceneSimPointsDisplay();
            if (typeof updatePatternExtractResolutionDisplay === 'function') updatePatternExtractResolutionDisplay();
        });
    }
    window.updateGeneratePointsDisplay = updateGeneratePointsDisplay;
    window.updateDesignToPhysicalPointsDisplay = updateDesignToPhysicalPointsDisplay;
    window.updateSceneSimPointsDisplay = updateSceneSimPointsDisplay;
    ensureDesignPagePointsHints();
    $('#generateImageBtn').click(async function () {
        if (isGenerateInProgress) return;
        isGenerateInProgress = true;
        if (typeof window.gtag === 'function') { window.gtag('event', 'design_generate_click', {}); }
        const prompt = composeUserPromptForGenerate();
        const refTotal = getRefKindCounts().total;
        if (!prompt && refTotal === 0) {
            alert(tr('customProduct.needPrompt', '請輸入文字描述'));
            isGenerateInProgress = false;
            return;
        }
        const mainKey = $('#imageCategoryMainSelect').val();
        const subKey = $('#imageCategorySubSelect').val();
        const categoryKeys = [];
        if (mainKey) categoryKeys.push(mainKey);
        if (subKey) categoryKeys.push(subKey);
        if (categoryKeys.length === 0) {
            alert(tr('customProduct.needMainCategoryForGenerate', '請先選擇主分類（必選），會影響生成的產品類型。'));
            isGenerateInProgress = false;
            return;
        }
        alertUnsupportedRefScopeBeforeGenerate();

        const btn = $(this);
        const originalText = btn.html();
        btn.prop('disabled', true).html('<i class="fas fa-spinner fa-spin me-2"></i>' + (tr('customProduct.generating', '設計稿建立中…')));
        // 手機版畫布：顯示 loading 脈衝
        $('#generatedImagePreviewWrap').addClass('is-loading');

        var orderedRefs = collectReferencePayload();
        var referenceImages = orderedRefs.referenceImages;
        var seedVal = $('#generationSeed').val();
        var seedNum = (seedVal !== '' && seedVal != null && Number.isInteger(Number(seedVal))) ? Number(seedVal) : null;

        try {
            const payload = {
                prompt,
                categoryKeys,
                aspectRatio: '1:1',
                resolution: '2K',
                output_format: 'jpeg'
            };
            if (referenceImages.length > 0) {
                payload.referenceImages = referenceImages;
                if (orderedRefs.referenceSources.length) payload.referenceSources = orderedRefs.referenceSources;
                // 表面工藝僅在已鎖定廠商數位原型時送出（避免移除原型後殘留勾選阻擋生圖）
                if (hasVendorPrototypeLock()) {
                    var capSel = collectSelectedCapabilitiesForGenerate();
                    if (capSel.keys.length) payload.selected_capability_keys = capSel.keys;
                    if (capSel.custom_labels.length) payload.selected_capability_custom_labels = capSel.custom_labels;
                }
            }
            if (seedNum != null) payload.seed = seedNum;
            payload.show_on_homepage = readDesignShowOnHomepageChecked();
            try {
                if (window.i18n && typeof window.i18n.getLang === 'function') payload.ui_locale = window.i18n.getLang();
            } catch (e) { /* ignore */ }

            var headers = { 'Content-Type': 'application/json' };
            try {
                var session = (typeof window.AuthService !== 'undefined' && window.AuthService.getSession) ? await window.AuthService.getSession() : null;
                if (session && session.access_token) headers['Authorization'] = 'Bearer ' + session.access_token;
            } catch (e) {}
            const response = await fetch('/api/generate-product-image', {
                method: 'POST',
                headers: headers,
                body: JSON.stringify(payload)
            });

            var text = await response.text();
            var result = null;
            try {
                result = text ? JSON.parse(text) : {};
            } catch (e) {
                if (typeof text === 'string' && text.trim().startsWith('<')) {
                    $('#generatedImagePreview').html(
                        '<div class="alert alert-warning">' +
                        '<h6><i class="fas fa-server me-2"></i>' + tr('customProduct.apiBadResponseTitle', 'API 未正確回應') + '</h6>' +
                        '<p class="mb-2">' + tr('customProduct.apiBadResponseBody', '伺服器回傳了網頁而非資料，請確認後端服務已啟動且網址正確（例如本機請用同一埠開啟頁面與 API）。') + '</p>' +
                        '<button type="button" class="btn btn-sm btn-warning" onclick="$(\'#generateImageBtn\').click()">' +
                        '<i class="fas fa-redo me-1"></i>' + tr('customProduct.retry', '重試') +
                        '</button></div>'
                    );
                    showGeneratedResult();
                    document.getElementById('generatedImagePreviewWrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    return;
                }
                throw e;
            }

            if (result && result.success) {
                if (window.fromRedesign) {
                    trackDesignAction('redesign_generate_ok');
                    window.fromRedesign = false;
                }
                generatedImageData = result.imageData;
                lastGeneratedImageUrl = result.imageUrl || null;
                lastGeneratedPrompt = prompt || '';
                lastGeneratedSeed = (result.seedUsed != null && result.seedUsed !== '') ? result.seedUsed : null;
                if (lastGeneratedSeed != null) $('#generationSeed').val(lastGeneratedSeed);
                if (typeof result.show_on_homepage === 'boolean') {
                    $('#designShowOnHomepage').prop('checked', result.show_on_homepage);
                }
                lastGeneratedProductId = null;
                if (result.product_id) lastGeneratedProductId = result.product_id;
                addGeneratedThumbnailToGallery(result.imageData, prompt, lastGeneratedSeed);
                var imgSrc = result.imageUrl || result.imageData || '';
                if (imgSrc && typeof setSceneSimPreview === 'function') setSceneSimPreview(imgSrc);
                window.__generatePreviewState = { kind: 'success', imgSrc: imgSrc, debugFlux: result.debugFlux };
                $('#generatedImagePreview').html(buildGenerateSuccessPreviewHtml(imgSrc, result.debugFlux));
                showGeneratedResult();
                invalidateGalleryCache();
                document.getElementById('generatedImagePreviewWrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                if (result.semantics_ok === false && result.semantics_error) {
                    alert(tr('customProduct.semanticsEnrichFailed', '圖已生成，但 AI 取名未寫入：') + result.semantics_error);
                }
                setTimeout(function () {
                    rememberGeneratedProductFromGallery(lastGeneratedImageUrl);
                    try { refreshPastGeneratedGallery(undefined, { force: true }); } catch (e) { console.warn(e); }
                }, 800);
            } else if (response.status === 402) {
                window.__generatePreviewState = { kind: '402' };
                var insuffMsg = tr('customProduct.insufficientCreditsDefault', '點數不足，無法生圖');
                $('#generatedImagePreview').html(
                    '<div class="alert alert-warning">' +
                    '<h6><i class="fas fa-coins me-2"></i>' + tr('customProduct.insufficientCreditsTitle', '點數不足') + '</h6>' +
                    '<p class="mb-2">' + escapeHtmlText(insuffMsg) + '</p>' +
                    '<a href="/credits.html" class="btn btn-sm btn-warning me-2"><i class="fas fa-plus me-1"></i>' + tr('customProduct.buyCredits', '購買點數') + '</a>' +
                    '<a href="/subscription-plans.html" class="btn btn-sm btn-outline-secondary"><i class="fas fa-crown me-1"></i>' + tr('customProduct.upgradePlan', '升級方案') + '</a>' +
                    '</div>'
                );
                showGeneratedResult();
                document.getElementById('generatedImagePreviewWrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            } else {
                var failErr = (result && result.error) ? String(result.error) : tr('customProduct.unknownError', '未知錯誤');
                window.__generatePreviewState = {
                    kind: 'fail',
                    error: failErr,
                    details: result.details,
                    debugFlux: result.debugFlux
                };
                var failHtml =
                    '<div class="alert alert-danger">' +
                    '<h6><i class="fas fa-exclamation-triangle me-2"></i>' + tr('customProduct.genFailedTitle', '生成失敗') + '</h6>' +
                    '<p class="mb-2">' + escapeHtmlText(failErr) + '</p>' +
                    (result.details ? '<p class="small text-muted mb-2">' + escapeHtmlText(String(result.details)) + '</p>' : '') +
                    '<button type="button" class="btn btn-sm btn-danger" onclick="$(\'#generateImageBtn\').click()">' +
                    '<i class="fas fa-redo me-1"></i>' + tr('customProduct.retry', '重試') +
                    '</button></div>';
                failHtml += buildFluxStaffDebugPreviewHtml(result.debugFlux);
                $('#generatedImagePreview').html(failHtml);
                showGeneratedResult();
                document.getElementById('generatedImagePreviewWrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        } catch (error) {
            console.error('Generate image error:', error);
            var isHtmlResponse = error instanceof SyntaxError && (error.message || '').indexOf('not valid JSON') !== -1;
            var msg = isHtmlResponse
                ? tr('customProduct.apiBadResponseBodyShort', '伺服器回傳了網頁而非資料，請確認後端服務已啟動且網址正確。')
                : tr('customProduct.networkFailBody', '請檢查網路連線或稍後再試');
            var title = isHtmlResponse ? tr('customProduct.apiBadResponseTitle', 'API 未正確回應') : tr('customProduct.networkFailTitle', '網路連線失敗');
            window.__generatePreviewState = { kind: 'network', isHtmlResponse: isHtmlResponse };
            $('#generatedImagePreview').html(
                '<div class="alert alert-warning">' +
                '<h6><i class="fas fa-' + (isHtmlResponse ? 'server' : 'wifi') + ' me-2"></i>' + title + '</h6>' +
                '<p class="mb-2">' + msg + '</p>' +
                '<button type="button" class="btn btn-sm btn-warning" onclick="$(\'#generateImageBtn\').click()">' +
                '<i class="fas fa-redo me-1"></i>' + tr('customProduct.retry', '重試') +
                '</button></div>'
            );
            showGeneratedResult();
            document.getElementById('generatedImagePreviewWrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } finally {
            isGenerateInProgress = false;
            btn.prop('disabled', false);
            if (typeof syncGenerateImageButtonLabel === 'function') syncGenerateImageButtonLabel();
            else btn.html(originalText);
            // 手機版畫布：移除 loading 脈衝
            $('#generatedImagePreviewWrap').removeClass('is-loading');
            unlockPageScroll(false);
        }
    });

    // 2. Textarea 自動長高（僅手機）
    var $prompt = $('#productPrompt');
    if (window.innerWidth <= 768) {
        $prompt.attr('rows', 1);
        $prompt.css({ 'resize': 'none', 'overflow': 'hidden', 'transition': 'height 0.1s ease', 'min-height': 'unset' });
        function autoGrowPrompt() {
            $prompt[0].style.height = 'auto';
            $prompt[0].style.height = ($prompt[0].scrollHeight) + 'px';
        }
        $prompt.on('input', autoGrowPrompt);
        autoGrowPrompt();
    }

    // ── 分類 Bottom Sheet（僅廠商版型 Tab 手機／桌機「變更分類」輔助）──
    (function catBottomSheet() {
        var catSheetInited = false;
        var currentMainCat = null;

        function isMobileCategoryUi() {
            return window.matchMedia('(max-width: 768px)').matches;
        }

        function catSheetEls() {
            return {
                $sheet: $('#catBottomSheet'),
                $list: $('#catBsList'),
                $title: $('#catBsTitle'),
                $back: $('#catBsBack'),
                $close: $('#catBsClose')
            };
        }

        // 更新分類按鈕標籤（產品設計 #catMobileBtn、廠商版型 #bs-cat-mobile-btn）
        function syncCatSheetChromeI18n() {
            var backLbl = tr('nav.back', '返回');
            var $back = $('#catBsBack');
            if ($back.length) {
                $back.attr('aria-label', backLbl);
                $back.find('.cat-bs-back-label').text('‹ ' + backLbl);
            }
            var $close = $('#catBsClose');
            if ($close.length) $close.text(tr('customProduct.categorySheetDone', '完成'));
        }

        function updateBtnLabel() {
            var mainText = $('#imageCategoryMainList .cat-option.selected').text().trim();
            var subText  = $('#imageCategorySubList  .cat-option.selected').text().trim();
            var label = mainText
                ? mainText + (subText ? ' › ' + subText : '')
                : (tr('customProduct.categoryRequired', '分類（必選）'));
            $('#bsCatMobileBtnLabel').text(label);
            var $mobileBtn = $('#bs-cat-mobile-btn');
            if (mainText) $mobileBtn.addClass('has-value');
            else $mobileBtn.removeClass('has-value');
        }
        window.updateCategoryMobileBtnLabels = updateBtnLabel;
        window.syncCatSheetChromeI18n = syncCatSheetChromeI18n;
        syncCatSheetChromeI18n();

        // 用 MutationObserver 監聽 subList 內容/class 變動，同步更新按鈕
        function watchList(id) {
            var el = document.getElementById(id);
            if (el && window.MutationObserver) {
                new MutationObserver(updateBtnLabel).observe(el, {
                    childList: true, subtree: true, attributes: true, attributeFilter: ['class']
                });
            }
        }
        watchList('imageCategoryMainList');
        watchList('imageCategorySubList');

        // 顯示主分類列表
        function showMainStep() {
            var els = catSheetEls();
            currentMainCat = null;
            els.$title.text(tr('customProduct.categorySheetChooseMain', '選擇主分類'));
            els.$back.css('visibility', 'hidden');
            els.$list.empty();
            var curMainKey = $('#imageCategoryMainSelect').val();
            categoriesData.forEach(function(c) {
                var key = c.key != null ? String(c.key) : '';
                var name = $('#imageCategoryMainList .cat-option[data-key="' + key.replace(/"/g, '&quot;') + '"]').text().trim() || c.name || key;
                var hasSub = c.subcategories && c.subcategories.length > 0;
                var isSel  = curMainKey === key;
                var $item  = $('<div class="cat-bs-item" role="button">');
                $item.append(
                    isSel
                        ? $('<i class="bi bi-check2 cat-bs-check">').text('')
                        : $('<span class="cat-bs-placeholder-icon">'),
                    $('<span>').text(name)
                );
                if (hasSub) $item.append($('<i class="bi bi-chevron-right cat-bs-chevron">'));
                if (isSel) $item.addClass('is-selected');
                $item.on('click', function() {
                    if (hasSub) {
                        showSubStep(c);
                    } else {
                        // 無子分類：直接觸發現有 click 並關閉
                        $('#imageCategoryMainList .cat-option[data-key="' + key.replace(/"/g, '&quot;') + '"]').trigger('click');
                        closeSheet();
                    }
                });
                els.$list.append($item);
            });
        }

        // 顯示子分類列表
        function showSubStep(mainCat) {
            var els = catSheetEls();
            currentMainCat = mainCat;
            var key = mainCat.key != null ? String(mainCat.key) : '';
            var mainName = $('#imageCategoryMainList .cat-option[data-key="' + key.replace(/"/g, '&quot;') + '"]').text().trim() || mainCat.name || key;
            els.$title.text(mainName);
            els.$back.css('visibility', 'visible');
            els.$list.empty();
            // 先觸發主分類 click，同步填好 sub list（現有 JS 邏輯）
            $('#imageCategoryMainList .cat-option[data-key="' + key.replace(/"/g, '&quot;') + '"]').trigger('click');
            var curSubKey = $('#imageCategorySubSelect').val();
            (mainCat.subcategories || []).forEach(function(sub) {
                var subKey  = sub.key != null ? String(sub.key) : '';
                var subName = $('#imageCategorySubList .cat-option[data-key="' + subKey.replace(/"/g, '&quot;') + '"]').text().trim() || sub.name || subKey;
                var isSel   = curSubKey === subKey;
                var $item   = $('<div class="cat-bs-item" role="button">');
                $item.append(
                    isSel
                        ? $('<i class="bi bi-check2 cat-bs-check">').text('')
                        : $('<span class="cat-bs-placeholder-icon">'),
                    $('<span>').text(subName)
                );
                if (isSel) $item.addClass('is-selected');
                $item.on('click', function() {
                    $('#imageCategorySubList .cat-option[data-key="' + subKey.replace(/"/g, '&quot;') + '"]').trigger('click');
                    closeSheet();
                });
                els.$list.append($item);
            });
        }

        function openSheet(forceDesktop) {
            ensureCatSheetBound(!!forceDesktop);
            showMainStep();
            var els = catSheetEls();
            els.$sheet.addClass('open').attr('aria-hidden', 'false');
            document.body.style.overflow = 'hidden';
        }

        function closeSheet() {
            var els = catSheetEls();
            els.$sheet.removeClass('open').attr('aria-hidden', 'true');
            document.body.style.overflow = '';
            unlockPageScroll(false);
            updateBtnLabel();
        }

        function ensureCatSheetBound(forceDesktop) {
            if (catSheetInited) return;
            if (!forceDesktop && !isMobileCategoryUi()) return;
            catSheetInited = true;
            var els = catSheetEls();
            els.$close.on('click', closeSheet);
            els.$back.on('click', showMainStep);
            els.$sheet.find('.cat-bs-backdrop').on('click', closeSheet);
            if (isMobileCategoryUi()) {
                $('#bs-cat-mobile-btn').removeClass('d-none').show();
                setTimeout(updateBtnLabel, 600);
            }
        }

        $(document).on('click', '#bs-cat-mobile-btn', function (e) {
            if (!isMobileCategoryUi()) return;
            e.preventDefault();
            openSheet(true);
        });

        window.matchdoOpenCategorySheet = function () {
            openSheet(true);
        };

        ensureCatSheetBound(false);
        try {
            window.matchMedia('(max-width: 768px)').addEventListener('change', function (e) {
                if (e.matches) ensureCatSheetBound(false);
            });
        } catch (e) { /* ignore */ }
    })();

    // 儲存此生成結果為訂製產品（含前端輸入的提示詞 generation_prompt）
    $(document).on('click', '#saveGeneratedProductBtn', function () {
        var btn = $(this);
        var promptText = (lastGeneratedPrompt || $('#productPrompt').val() || '').trim();
        var title = promptText
            ? promptText.substring(0, 56) + (promptText.length > 56 ? '…' : '')
            : tr('customProduct.untitledDesign', '未命名');
        var description = tr('customProduct.noDescription', '（無描述）');
        var seedToSave = lastGeneratedSeed;
        if (seedToSave == null || seedToSave === '') {
            var seedInput = $('#generationSeed').val();
            if (seedInput !== '' && Number.isInteger(Number(seedInput))) seedToSave = Number(seedInput);
        }
        var imageUrl = lastGeneratedImageUrl;
        if (!imageUrl && generatedImageData && typeof generatedImageData === 'string' && generatedImageData.indexOf('data:') === 0) {
            imageUrl = generatedImageData;
        }
        if (!imageUrl) {
            alert(tr('customProduct.noImageToSaveYet', '尚無可儲存的生成圖，請先生成設計稿。'));
            return;
        }
        getAuthToken(function (token) {
            if (!token) {
                alert(tr('customProduct.loginToSave', '請先登入後再儲存。'));
                return;
            }
            var mainKey = $('#imageCategoryMainSelect').val() || '';
            var subKey = $('#imageCategorySubSelect').val() || '';
            var orderedRefs = collectReferencePayload();
            var refSourcesList = orderedRefs.referenceSources;
            var firstRefImageUrl = orderedRefs.referenceImages.length ? orderedRefs.referenceImages[0] : null;
            var payload = {
                title: title,
                description: description,
                category_key: mainKey || null,
                subcategory_key: subKey || null,
                generation_prompt: promptText || null,
                generation_seed: seedToSave != null ? seedToSave : null,
                ai_generated_image_url: imageUrl
            };
            if (firstRefImageUrl) payload.reference_image_url = firstRefImageUrl;
            if (refSourcesList.length) payload.reference_sources = refSourcesList;
            payload.show_on_homepage = readDesignShowOnHomepageChecked();
            btn.prop('disabled', true).html('<i class="fas fa-spinner fa-spin me-1"></i>' + tr('customProduct.savingBtn', '儲存中...'));
            fetch('/api/custom-products', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
                body: JSON.stringify(payload)
            })
                .then(function (res) { return res.text().then(function (text) {
                    var data = {};
                    try { data = (text && text.trim() && text.trim().startsWith('{')) ? JSON.parse(text) : {}; } catch (e) {}
                    return { ok: res.ok, data: data };
                }); })
                .then(function (r) {
                    if (r.ok && r.data && r.data.success) {
                        alert(tr('customProduct.saveSuccessMyProducts', '已儲存至「我的訂製產品」。'));
                        invalidateGalleryCache();
                        setTimeout(function () {
                            try { refreshPastGeneratedGallery(undefined, { skipIfSame: true }); } catch (e) { console.warn(e); }
                        }, 1200);
                    } else {
                        alert(r.data && r.data.error ? r.data.error : tr('customProduct.saveFailed', '儲存失敗'));
                    }
                })
                .catch(function (err) {
                    console.warn('save product:', err);
                    alert(tr('customProduct.saveFailedRetry', '儲存失敗，請稍後再試'));
                })
                .finally(function () { btn.prop('disabled', false).html('<i class="fas fa-save me-1"></i>' + tr('customProduct.saveAsMyProductBtn', '儲存為我的訂製產品')); });
        });
    });

    // 返回頂部
    $('.back-to-top').click(function () {
        $('html, body').animate({ scrollTop: 0 }, 'slow');
        return false;
    });

    // 滾動時顯示返回頂部按鈕
    $(window).scroll(function () {
        if ($(this).scrollTop() > 100) {
            $('.back-to-top').fadeIn();
        } else {
            $('.back-to-top').fadeOut();
        }
    });

    // 取得目前登入 token（優先用 AuthService 與站上一致，避免 session 尚未就緒拿不到 token）
    function getAuthToken(cb) {
        if (typeof window.AuthService !== 'undefined' && window.AuthService.getSession) {
            window.AuthService.getSession().then(function (session) {
                cb(session && session.access_token ? session.access_token : null);
            }).catch(function () { cb(null); });
            return;
        }
        try {
            var c = window.__supabaseClient || window.supabaseClient || (typeof supabase !== 'undefined' && supabase && supabase.createClient ? supabase : null);
            if (c && c.auth) {
                c.auth.getSession().then(function (r) { cb(r && r.data && r.data.session ? r.data.session.access_token : null); }).catch(function () { cb(null); });
                return;
            }
            for (var i = 0; i < (localStorage.length || 0); i++) {
                var k = localStorage.key(i);
                if (k && k.indexOf('sb-') === 0 && k.indexOf('-auth-token') > 0) {
                    var raw = localStorage.getItem(k);
                    if (raw) {
                        try {
                            var data = JSON.parse(raw);
                            if (data && data.access_token) { cb(data.access_token); return; }
                        } catch (parseErr) {}
                    }
                }
            }
        } catch (e) {}
        cb(null);
    }

    // 右側：數位資產 gallery（分頁 25 張 + 往下滑載入更多）
    var GALLERY_CACHE_KEY = 'customProductGalleryCache';
    var GALLERY_CACHE_MAX_AGE_MS = 10 * 60 * 1000;
    var GALLERY_PAGE_SIZE = 25;
    /** 右側縮圖格約 100px；首屏只急載可視區，其餘 lazy（勿把整頁 25 張都 eager） */
    var GALLERY_EAGER_COUNT = 8;
    var galleryActiveTab = 'designs';
    var galleryOwnerDisplay = '';
    var galleryPaging = { offset: 0, hasMore: false, loading: false, observer: null, observeTimer: null, fetchGen: 0 };
    var galleryHistoryBootstrapped = false;

    function invalidateGalleryCache() {
        try { sessionStorage.removeItem(GALLERY_CACHE_KEY); } catch (e) {}
    }

    function normalizeGalleryImageUrl(url) {
        if (!url || typeof url !== 'string') return '';
        url = url.trim();
        if (!url) return '';
        if (/^https?:\/\//i.test(url) || url.indexOf('data:') === 0) return url;
        if (url.indexOf('//') === 0) return (window.location.protocol || 'https:') + url;
        var origin = window.location.origin || '';
        return origin + (url.charAt(0) === '/' ? '' : '/') + url;
    }

    /** 右側 ~100px 縮圖：走 /api/img-thumb（約 240px）；data:/本機相對路徑維持原樣 */
    function galleryListThumbUrl(fullUrl) {
        var u = normalizeGalleryImageUrl(fullUrl);
        if (!u || u.indexOf('data:') === 0) return u;
        if (u.indexOf('/api/img-thumb') === 0 || u.indexOf('/api/proxy-image') === 0) return u;
        if (!/^https:\/\//i.test(u)) return u;
        if (u.indexOf('media.matchdo.cc/') < 0 && u.indexOf('supabase.co/') < 0) return u;
        return '/api/img-thumb?w=240&url=' + encodeURIComponent(u);
    }

    function galleryProductImageUrl(p) {
        return normalizeGalleryImageUrl((p && (p.ai_generated_image_url || p.reference_image_url)) || '');
    }

    function attachPastItemImageUrl($cell, url) {
        if (!$cell || !$cell.length) return;
        var u = String(url || '').trim();
        $cell.data('imageUrl', u);
        // 超長 data URL 不可寫進 HTML attribute，瀏覽器會截斷，點開資產庫就一片空白
        if (u && u.indexOf('data:') !== 0 && u.length < 2048) {
            $cell.attr('data-image-url', u);
        } else {
            $cell.removeAttr('data-image-url');
        }
    }

    function attachPastItemRefSources($cell, list) {
        if (!$cell || !$cell.length) return;
        $cell.data('referenceSources', Array.isArray(list) ? list : []);
        $cell.removeAttr('data-reference-sources');
    }

    function readPastItemImageUrl($wrap) {
        if (!$wrap || !$wrap.length) return '';
        // 優先 data（原圖）；img.src 可能是 /api/img-thumb 縮圖
        var fromData = $wrap.data('imageUrl');
        if (fromData) return String(fromData).trim();
        var fromAttr = String($wrap.attr('data-image-url') || '').trim();
        if (fromAttr) return fromAttr;
        var img = $wrap.find('img').get(0);
        var fromImg = img ? String(img.currentSrc || img.src || '').trim() : '';
        if (fromImg && fromImg.indexOf('javascript:') !== 0 && fromImg !== window.location.href) return fromImg;
        return '';
    }

    function readPastItemRefSources($wrap) {
        if (!$wrap || !$wrap.length) return [];
        var stored = $wrap.data('referenceSources');
        if (Array.isArray(stored)) return stored;
        var raw = $wrap.attr('data-reference-sources') || '';
        if (!raw) return [];
        try {
            var parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    }

    function getGalleryTitle(ownerDisplay) {
        return (ownerDisplay || tr('customProduct.thisAccount', '該帳號')) + tr('customProduct.digitalAssetsSuffix', '的數位資產');
    }

    function isGenericGalleryDesignTitle(title) {
        var s = String(title || '').trim();
        if (!s) return true;
        var generic = ['產品設計稿', '產品設計圖', '未命名', 'Untitled', 'Product design', 'Product design draft', 'Design draft'];
        for (var i = 0; i < generic.length; i++) {
            if (s === generic[i] || s.toLowerCase() === generic[i].toLowerCase()) return true;
        }
        return false;
    }

    function galleryTextCopiedFromPrompt(text, genPrompt) {
        var t = String(text || '').trim();
        var gp = String(genPrompt || '').trim();
        if (!t || !gp) return false;
        if (t === gp) return true;
        if (gp.length > 80 && t === gp.substring(0, 80) + '…') return true;
        var head = t.replace(/…$/, '');
        if (head.length >= 6 && gp.indexOf(head) === 0 && gp.length > head.length) return true;
        return false;
    }

    function designPageLangIsEn() {
        var lang = (window.i18n && typeof window.i18n.getLang === 'function') ? window.i18n.getLang() : '';
        return String(lang || '').toLowerCase().indexOf('zh') !== 0;
    }
    function gallerySemDisplayTitle(sem) {
        if (!sem || typeof sem !== 'object') return '';
        var zh = (sem.product_title_zh || '').trim();
        var en = (sem.product_title_en || '').trim();
        return designPageLangIsEn() ? (en || zh) : (zh || en);
    }
    function pickGalleryProductCardTitle(p) {
        if (p && p.title_naming_pending) {
            return tr('customProduct.titleNamingInProgress', '命名中…');
        }
        var gp = String((p.analysis_json && p.analysis_json.generation_prompt) || p.generation_prompt || '').trim();
        var title = String(p.title || '').trim();
        if (title && !isGenericGalleryDesignTitle(title) && !galleryTextCopiedFromPrompt(title, gp)) return title;
        var sem = p.image_semantics_json;
        if (typeof sem === 'string') { try { sem = JSON.parse(sem); } catch (_) { sem = null; } }
        var semTitle = gallerySemDisplayTitle(sem);
        if (semTitle && !galleryTextCopiedFromPrompt(semTitle, gp)) return semTitle;
        return tr('customProduct.untitledDesign', '未命名');
    }

    function gallerySeedSuffix(seedStr) {
        if (!seedStr) return '';
        return tf('customProduct.galleryCardSeedSuffix', ' · Seed: {seed}', { seed: seedStr });
    }

    function buildPastItemWrapFromProduct(p, eagerLoad) {
        var url = galleryProductImageUrl(p);
        if (!url) return null;
        var genPrompt = String((p.analysis_json && p.analysis_json.generation_prompt) || p.generation_prompt || '').trim();
        var promptAttr = genPrompt.replace(/"/g, '&quot;').replace(/</g, '&lt;');
        var displayTitle = pickGalleryProductCardTitle(p);
        var seedStr = (p.analysis_json && p.analysis_json.generation_seed != null) ? String(p.analysis_json.generation_seed) : (p.generation_seed != null ? String(p.generation_seed) : '');
        var ownerDisplay = (p.owner_display != null && String(p.owner_display).trim()) ? String(p.owner_display).trim() : (p.owner_email || '');
        var tip = displayTitle + gallerySeedSuffix(seedStr);
        var showOnHomepage = p.show_on_homepage !== false;
        var catKey = (p.category != null && p.category !== '') ? String(p.category) : ((p.analysis_json && p.analysis_json.category) != null ? String(p.analysis_json.category) : '');
        var subKey = (p.subcategory_key != null && p.subcategory_key !== '') ? String(p.subcategory_key) : ((p.analysis_json && p.analysis_json.subcategory_key) != null ? String(p.analysis_json.subcategory_key) : '');
        var $cell = $('<div class="past-item-wrap"></div>').attr({
            'data-prompt': promptAttr,
            'data-seed': seedStr,
            'data-owner-display': ownerDisplay,
            'data-product-id': p.id || '',
            'data-show-on-homepage': showOnHomepage ? '1' : '0',
            'data-category-key': catKey,
            'data-subcategory-key': subKey
        });
        attachPastItemImageUrl($cell, url);
        attachPastItemRefSources($cell, (p.reference_sources && Array.isArray(p.reference_sources)) ? p.reference_sources : []);
        var $img = $('<img>').attr({ src: galleryListThumbUrl(url), alt: displayTitle });
        if (eagerLoad) {
            $img.attr({ loading: 'eager', fetchpriority: 'high', decoding: 'async' });
        } else {
            $img.attr({ loading: 'lazy', decoding: 'async' });
        }
        $img.on('error', function () {
            if (this.getAttribute('data-thumb-fallback') === '1') {
                $(this).addClass('past-item-img-error');
                return;
            }
            this.setAttribute('data-thumb-fallback', '1');
            this.src = url;
        });
        $cell.append($('<a class="past-item" href="#" role="button">').attr('title', tip).append($img));
        var caption = displayTitle + gallerySeedSuffix(seedStr);
        $cell.append($('<p class="past-item-caption text-muted small mb-0">').attr('title', tip).text(caption));
        attachPastItemDeleteBtn($cell, p.id || '');
        return $cell;
    }

    function appendGalleryProducts(grid, products, eagerFirstPage) {
        var eagerCount = eagerFirstPage ? Math.min(products.length, GALLERY_EAGER_COUNT) : 0;
        (products || []).forEach(function (p, idx) {
            var $cell = buildPastItemWrapFromProduct(p, idx < eagerCount);
            if ($cell) grid.append($cell);
        });
    }

    function buildPastItemWrapFromSession(item) {
        var dataUrl = item.href || item;
        var prompt = (item.prompt != null && item.prompt !== undefined) ? String(item.prompt) : '';
        var seed = (item.seed != null && item.seed !== undefined) ? String(item.seed) : '';
        var url = String(dataUrl || '').trim();
        var tip = (prompt ? String(prompt).replace(/"/g, '&quot;').replace(/</g, '&lt;') : '') || tr('customProduct.thisGenerationZoom', '本次生成（點擊放大）');
        if (seed) tip += gallerySeedSuffix(seed);
        var $cell = $('<div class="past-item-wrap"></div>').attr({ 'data-prompt': prompt, 'data-seed': seed !== '' ? seed : '', 'data-owner-display': '' });
        attachPastItemImageUrl($cell, url);
        $cell.append($('<a class="past-item" href="#" role="button">').attr('title', tip).append($('<img>').attr({ src: url, alt: '' })));
        var caption = (prompt ? prompt.substring(0, 120) : tr('customProduct.thisGeneration', '本次生成')) + gallerySeedSuffix(seed);
        $cell.append($('<p class="past-item-caption text-muted small mb-0">').text(caption));
        return $cell;
    }

    function ensurePastGalleryShell(wrap, ownerDisplay) {
        if (ownerDisplay) galleryOwnerDisplay = ownerDisplay;
        var titleOwner = galleryOwnerDisplay || ownerDisplay || '';
        if (!wrap.find('.past-gallery-inner').length) {
            wrap.html(
                '<p class="past-gallery-title"></p>' +
                '<div id="pastGalleryTabs" class="dap-tabs past-gallery-tabs" role="tablist" aria-label="' + escapeHtmlText(tr('customProduct.pastGalleryTabsAria', '數位資產分類')) + '"></div>' +
                '<div class="past-gallery-inner"></div>' +
                '<div id="pastGalleryScrollSentinel" class="past-gallery-sentinel" aria-hidden="true"></div>'
            );
            initPastGalleryTabs(wrap.find('#pastGalleryTabs'));
        }
        wrap.find('.past-gallery-title').text(getGalleryTitle(titleOwner));
        return wrap.find('.past-gallery-inner');
    }

    function updatePastGalleryTabsActive(tab) {
        var $tabs = $('#pastGalleryTabs');
        if (!$tabs.length) return;
        $tabs.find('[data-gallery-tab]').each(function () {
            var key = $(this).attr('data-gallery-tab');
            $(this).toggleClass('active', key === tab);
        });
    }

    function initPastGalleryTabs($tabsEl) {
        if (!$tabsEl.length || $tabsEl.data('inited')) return;
        $tabsEl.data('inited', true);
        var tabs = (window.MatchdoDigitalAssetPicker && (window.MatchdoDigitalAssetPicker.getTabs
            ? window.MatchdoDigitalAssetPicker.getTabs()
            : window.MatchdoDigitalAssetPicker.TABS)) || [
            { key: 'designs', label: (typeof t === 'function' ? tr('myCustomProducts.tabDesigns', '設計稿') : '設計稿') },
            { key: 'promo', label: (typeof t === 'function' ? tr('myCustomProducts.tabPromo', '情境圖') : '情境圖') },
            { key: 'favorites', label: (typeof t === 'function' ? tr('myCustomProducts.tabFavs', '我的最愛') : '我的最愛') }
        ];
        $tabsEl.html(tabs.map(function (t) {
            return '<button type="button" class="dap-tab' + (t.key === galleryActiveTab ? ' active' : '') + '" data-gallery-tab="' + t.key + '">' + t.label + '</button>';
        }).join(''));
        $tabsEl.on('click', '[data-gallery-tab]', function () {
            var tab = $(this).attr('data-gallery-tab');
            if (!tab || tab === galleryActiveTab) return;
            galleryActiveTab = tab;
            updatePastGalleryTabsActive(tab);
            galleryPaging.fetchGen += 1;
            galleryPaging.offset = 0;
            galleryPaging.hasMore = false;
            galleryPaging.loading = false;
            teardownGalleryScrollObserver();
            setGallerySentinelState('hidden');
            var wrap = $('#pastGeneratedGallery');
            var grid = ensurePastGalleryShell(wrap, galleryOwnerDisplay);
            grid.removeClass('is-promo-tab is-favorites-tab is-material-combo-tab is-print-tab');
            if (tab === 'promo') grid.addClass('is-promo-tab');
            else if (tab === 'favorites') grid.addClass('is-favorites-tab');
            else if (tab === 'material_combo') grid.addClass('is-material-combo-tab');
            else if (tab === 'print') grid.addClass('is-print-tab');
            grid.html('<p class="text-muted small mb-0"><i class="fas fa-spinner fa-spin me-1"></i>' + (tr('home.loading', '載入中…')) + '</p>');
            refreshPastGeneratedGallery(undefined, { force: true });
        });
    }

    function buildPastItemWrapFromAltAsset(item, tab, eagerLoad) {
        var url = normalizeGalleryImageUrl(item.url);
        if (!url) return null;
        var promptText = String(item.title || '').replace(/"/g, '&quot;').replace(/</g, '&lt;');
        var tip = promptText || (tab === 'promo' ? tr('myCustomProducts.tabPromo', '情境圖')
            : (tab === 'material_combo' ? tr('nav.materialCombination', '材料組合')
                : (tab === 'print' ? tr('myCustomProducts.tabPrint', '印花') : tr('myCustomProducts.tabFavs', '我的最愛'))));
        var comboJson = item.material_combo ? JSON.stringify(item.material_combo) : '';
        var $cell = $('<div class="past-item-wrap"></div>').attr({
            'data-prompt': promptText,
            'data-seed': '',
            'data-owner-display': galleryOwnerDisplay || ''
        });
        attachPastItemImageUrl($cell, url);
        if (comboJson) $cell.attr('data-material-combo', comboJson);
        if (tab === 'print') $cell.attr('data-print-asset', '1');
        if (tab === 'material_combo' && item.sourceId) {
            $cell.attr('data-combo-id', item.sourceId);
        }
        if (tab === 'print' && item.sourceId) {
            $cell.attr('data-print-id', item.sourceId);
        }
        var $img = $('<img>').attr({ src: galleryListThumbUrl(url), alt: '' });
        if (eagerLoad) {
            $img.attr({ loading: 'eager', fetchpriority: 'high', decoding: 'async' });
        } else {
            $img.attr({ loading: 'lazy', decoding: 'async' });
        }
        $img.on('error', function () {
            // 縮圖失敗時退回原圖，避免整格空白
            if (this.getAttribute('data-thumb-fallback') === '1') {
                $(this).addClass('past-item-img-error');
                return;
            }
            this.setAttribute('data-thumb-fallback', '1');
            this.src = url;
        });
        $cell.append($('<a class="past-item" href="#" role="button">').attr('title', tip).append($img));
        $cell.append($('<p class="past-item-caption text-muted small mb-0">').attr('title', tip).text(tip));
        if (tab === 'material_combo' && item.sourceId) {
            attachPastMaterialComboDeleteBtn($cell, item.sourceId);
        }
        if (tab === 'print' && item.sourceId) {
            attachPastPrintDeleteBtn($cell, item.sourceId);
        }
        return $cell;
    }

    function refreshPastGalleryAltTab(optionalToken, tab) {
        var wrap = $('#pastGeneratedGallery');
        if (!wrap.length) return;
        var myGen = galleryPaging.fetchGen;
        galleryPaging.hasMore = false;
        galleryPaging.loading = false;
        teardownGalleryScrollObserver();
        setGallerySentinelState('hidden');

        function renderAltItems(items) {
            if (myGen !== galleryPaging.fetchGen) return;
            var grid = ensurePastGalleryShell(wrap, galleryOwnerDisplay);
            grid.empty().removeClass('is-promo-tab is-favorites-tab is-material-combo-tab is-print-tab');
            if (tab === 'promo') grid.addClass('is-promo-tab');
            else if (tab === 'favorites') grid.addClass('is-favorites-tab');
            else if (tab === 'material_combo') grid.addClass('is-material-combo-tab');
            else if (tab === 'print') grid.addClass('is-print-tab');
            updatePastGalleryTabsActive(tab);
            if (!items.length) {
                var emptyMsg = (window.MatchdoDigitalAssetPicker && window.MatchdoDigitalAssetPicker.emptyMessage)
                    ? window.MatchdoDigitalAssetPicker.emptyMessage(tab)
                    : tr('customProduct.noHistoryYet', '尚無歷史生成的圖（儲存後的圖會保留，重整後仍可看到）');
                grid.append($('<p class="text-muted small mb-0">').text(emptyMsg));
                grid.append($('<button type="button" class="btn btn-sm btn-outline-secondary mt-2 js-reload-history"><i class="fas fa-sync-alt me-1"></i>').text(tr('customProduct.reload', '重新載入')));
            } else {
                items.forEach(function (item, idx) {
                    var $cell = buildPastItemWrapFromAltAsset(item, tab, idx < GALLERY_EAGER_COUNT);
                    if ($cell) grid.append($cell);
                });
            }
            $('#generatedImagePlaceholder').hide();
        }

        function doFetch(token) {
            if (!token) {
                wrap.html(
                    '<p class="past-gallery-title">' + getGalleryTitle('') + '</p>' +
                    '<div id="pastGalleryTabs" class="dap-tabs past-gallery-tabs" role="tablist" aria-label="' + escapeHtmlText(tr('customProduct.pastGalleryTabsAria', '數位資產分類')) + '"></div>' +
                    '<div class="past-gallery-inner"><p class="text-muted small mb-0">' + tr('customProduct.loginToViewHistory', '請登入後查看歷史生成的圖') + '</p>' +
                    '<button type="button" class="btn btn-sm btn-outline-secondary mt-2 js-reload-history"><i class="fas fa-sync-alt me-1"></i>' + tr('customProduct.reload', '重新載入') + '</button></div>'
                );
                initPastGalleryTabs(wrap.find('#pastGalleryTabs'));
                updatePastGalleryTabsActive(tab);
                $('#generatedImagePlaceholder').hide();
                return;
            }
            var picker = window.MatchdoDigitalAssetPicker;
            if (!picker || typeof picker.fetchTabItems !== 'function') {
                renderAltItems([]);
                return;
            }
            picker.fetchTabItems(tab).then(function (res) {
                if (myGen !== galleryPaging.fetchGen) return;
                if (!res.ok) {
                    var grid = ensurePastGalleryShell(wrap, galleryOwnerDisplay);
                    grid.html('<p class="text-warning small mb-0">' + tr('customProduct.loadHistoryError', '無法載入歷史，請按「重新載入」再試') + '</p>');
                    $('#generatedImagePlaceholder').hide();
                    return;
                }
                renderAltItems(picker.normalizeItems(tab, res.data || {}));
            }).catch(function () {
                if (myGen !== galleryPaging.fetchGen) return;
                var grid = ensurePastGalleryShell(wrap, galleryOwnerDisplay);
                grid.html('<p class="text-warning small mb-0">' + tr('customProduct.loadHistoryError', '無法載入歷史，請按「重新載入」再試') + '</p>');
                $('#generatedImagePlaceholder').hide();
            });
        }

        if (optionalToken != null && optionalToken !== '') doFetch(optionalToken);
        else getAuthToken(doFetch);
    }

    function setGallerySentinelState(state) {
        var $s = $('#pastGalleryScrollSentinel');
        if (!$s.length) return;
        if (state === 'hidden') {
            $s.addClass('d-none').removeClass('is-loading').empty();
        } else if (state === 'loading') {
            $s.removeClass('d-none').addClass('is-loading').html(
                '<p class="text-muted small mb-0 text-center py-2"><i class="fas fa-spinner fa-spin me-1"></i>' +
                (tr('customProduct.galleryLoadingMore', '載入更多…')) + '</p>'
            );
        } else {
            $s.removeClass('d-none is-loading').empty();
        }
    }

    function teardownGalleryScrollObserver() {
        if (galleryPaging.observeTimer) {
            clearTimeout(galleryPaging.observeTimer);
            galleryPaging.observeTimer = null;
        }
        if (galleryPaging.observer) {
            galleryPaging.observer.disconnect();
            galleryPaging.observer = null;
        }
    }

    function ensureGalleryScrollObserver() {
        if (galleryPaging.observer || typeof IntersectionObserver === 'undefined') return;
        var sentinel = document.getElementById('pastGalleryScrollSentinel');
        if (!sentinel) return;
        galleryPaging.observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) loadMoreGalleryProducts();
            });
        }, { root: null, rootMargin: '120px', threshold: 0 });
        galleryPaging.observer.observe(sentinel);
    }

    function syncGalleryPagingAfterFetch(hasMore, loadedCount) {
        galleryPaging.hasMore = !!hasMore;
        galleryPaging.offset = loadedCount;
        if (galleryPaging.hasMore) {
            setGallerySentinelState('idle');
            teardownGalleryScrollObserver();
            galleryPaging.observeTimer = setTimeout(function () {
                galleryPaging.observeTimer = null;
                if (galleryPaging.hasMore && !galleryPaging.loading) ensureGalleryScrollObserver();
            }, 500);
        } else {
            setGallerySentinelState('hidden');
            teardownGalleryScrollObserver();
        }
    }

    function fetchGalleryPage(token, offset, limit) {
        var q = '?gallery=1&limit=' + limit + '&offset=' + (offset || 0);
        var lang = (window.i18n && typeof window.i18n.getLang === 'function') ? window.i18n.getLang() : '';
        if (lang && String(lang).toLowerCase().indexOf('zh') !== 0) {
            q += '&lang=' + encodeURIComponent(String(lang).split('-')[0]);
        }
        return fetch('/api/custom-products' + q, { headers: { 'Authorization': 'Bearer ' + token } })
            .then(function (res) {
                return res.text().then(function (text) {
                    return { ok: res.ok, status: res.status, text: text };
                });
            })
            .then(function (r) {
                if (!r.ok) {
                    return { ok: false, status: r.status, products: [], hasMore: false };
                }
                var data = {};
                try {
                    data = (r.text && r.text.trim() && r.text.trim().startsWith('{')) ? JSON.parse(r.text) : {};
                } catch (e) {
                    return { ok: false, products: [], hasMore: false };
                }
                return {
                    ok: true,
                    products: Array.isArray(data.products) ? data.products : [],
                    hasMore: !!data.hasMore
                };
            })
            .catch(function () {
                return { ok: false, products: [], hasMore: false };
            });
    }

    function cacheGalleryFirstPage(products, ownerDisplay, hasMore) {
        try {
            if (!products || !products.length) return;
            var toCache = products.map(function (p) {
                return {
                    id: p.id, ai_generated_image_url: p.ai_generated_image_url, reference_image_url: p.reference_image_url,
                    generation_prompt: p.generation_prompt, generation_seed: p.generation_seed, title: p.title,
                    owner_display: p.owner_display, owner_email: p.owner_email, show_on_homepage: p.show_on_homepage,
                    category: p.category, subcategory_key: p.subcategory_key, analysis_json: p.analysis_json,
                    reference_sources: p.reference_sources
                };
            });
            sessionStorage.setItem(GALLERY_CACHE_KEY, JSON.stringify({
                products: toCache,
                ownerDisplay: ownerDisplay || '',
                hasMore: !!hasMore,
                ts: Date.now()
            }));
        } catch (e) {}
    }

    function loadMoreGalleryProducts(optionalToken) {
        if (galleryPaging.loading || !galleryPaging.hasMore) return;
        galleryPaging.loading = true;
        teardownGalleryScrollObserver();
        setGallerySentinelState('loading');
        var myGen = galleryPaging.fetchGen;
        function doFetch(token) {
            if (!token) {
                galleryPaging.loading = false;
                setGallerySentinelState('idle');
                syncGalleryPagingAfterFetch(galleryPaging.hasMore, galleryPaging.offset);
                return;
            }
            fetchGalleryPage(token, galleryPaging.offset, GALLERY_PAGE_SIZE).then(function (result) {
                if (myGen !== galleryPaging.fetchGen) return;
                galleryPaging.loading = false;
                if (!result.ok || !result.products.length) {
                    galleryPaging.hasMore = false;
                    setGallerySentinelState('hidden');
                    teardownGalleryScrollObserver();
                    return;
                }
                var grid = $('#pastGeneratedGallery .past-gallery-inner');
                appendGalleryProducts(grid, result.products, false);
                galleryPaging.offset += result.products.length;
                syncGalleryPagingAfterFetch(result.hasMore, galleryPaging.offset);
            });
        }
        if (optionalToken) doFetch(optionalToken);
        else getAuthToken(doFetch);
    }

    function countGalleryDbItems() {
        var n = 0;
        $('#pastGeneratedGallery .past-item-wrap[data-product-id]').each(function () {
            if ($(this).attr('data-product-id')) n += 1;
        });
        return n;
    }

    function refillGallerySlotAfterDelete(optionalToken) {
        if (!galleryPaging.hasMore || galleryPaging.loading) return;
        function doRefill(token) {
            if (!token) return;
            var domCount = countGalleryDbItems();
            galleryPaging.offset = domCount;
            galleryPaging.loading = true;
            fetchGalleryPage(token, domCount, 1).then(function (result) {
                galleryPaging.loading = false;
                if (!result.ok) return;
                if (!result.products.length) {
                    galleryPaging.hasMore = false;
                    syncGalleryPagingAfterFetch(false, galleryPaging.offset);
                    return;
                }
                var p = result.products[0];
                var pid = String(p.id || '');
                var duplicate = false;
                $('#pastGeneratedGallery .past-item-wrap[data-product-id]').each(function () {
                    if (String($(this).attr('data-product-id')) === pid) {
                        duplicate = true;
                        return false;
                    }
                });
                if (duplicate) {
                    syncGalleryPagingAfterFetch(galleryPaging.hasMore, galleryPaging.offset);
                    return;
                }
                var grid = $('#pastGeneratedGallery .past-gallery-inner');
                var $cell = buildPastItemWrapFromProduct(p, false);
                if ($cell && grid.length) grid.append($cell);
                galleryPaging.offset = domCount + 1;
                syncGalleryPagingAfterFetch(result.hasMore, galleryPaging.offset);
            });
        }
        if (optionalToken) doRefill(optionalToken);
        else getAuthToken(doRefill);
    }

    function deleteCustomProductById(productId, cb) {
        if (!productId) return;
        var msg = tr('customProduct.deleteDesignConfirm', '確定要刪除此設計？刪除後無法復原。');
        if (!confirm(msg)) return;
        getAuthToken(function (token) {
            if (!token) {
                alert(tr('customProduct.loginToViewHistory', '請先登入'));
                return;
            }
            fetch('/api/custom-products/' + encodeURIComponent(productId), {
                method: 'DELETE',
                headers: { 'Authorization': 'Bearer ' + token }
            }).then(function (res) {
                return res.text().then(function (text) {
                    var data = {};
                    try { data = (text && text.trim().startsWith('{')) ? JSON.parse(text) : {}; } catch (e) {}
                    return { ok: res.ok, data: data };
                });
            }).then(function (r) {
                if (r.ok && r.data && r.data.success) {
                    invalidateGalleryCache();
                    if (typeof cb === 'function') cb(true);
                } else {
                    alert((r.data && r.data.error) || tr('customProduct.deleteDesignFailed', '刪除失敗'));
                    if (typeof cb === 'function') cb(false);
                }
            }).catch(function () {
                alert(tr('customProduct.deleteDesignFailed', '刪除失敗'));
                if (typeof cb === 'function') cb(false);
            });
        });
    }

    function attachPastItemDeleteBtn($cell, productId) {
        if (!productId || !$cell || !$cell.length) return;
        var label = tr('customProduct.deleteDesign', '刪除');
        var $del = $('<button type="button" class="past-item-delete" aria-label="' + label + '" title="' + label + '">×</button>');
        $del.on('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            deleteCustomProductById(productId, function (ok) {
                if (!ok) return;
                $cell.remove();
                refillGallerySlotAfterDelete();
                var modalPid = $('#pastItemModalDelete').data('product-id');
                if (modalPid && String(modalPid) === String(productId)) {
                    var modalEl = document.getElementById('pastItemModal');
                    if (modalEl && typeof hideBootstrapModal === 'function') hideBootstrapModal(modalEl);
                }
            });
        });
        $cell.append($del);
    }

    function deleteMaterialComboById(comboId, cb) {
        if (!comboId) return;
        if (!confirm(tr('customProduct.deleteMaterialComboConfirm', '確定要刪除此材料組合？刪除後無法復原。'))) return;
        getAuthToken(function (token) {
            if (!token) {
                alert(tr('customProduct.loginToViewHistory', '請先登入'));
                return;
            }
            fetch('/api/me/material-combo-generations/' + encodeURIComponent(comboId), {
                method: 'DELETE',
                headers: { 'Authorization': 'Bearer ' + token }
            }).then(function (res) {
                return res.text().then(function (text) {
                    var data = {};
                    try { data = (text && text.trim().startsWith('{')) ? JSON.parse(text) : {}; } catch (e) {}
                    return { ok: res.ok, data: data };
                });
            }).then(function (r) {
                if (r.ok && r.data && r.data.success) {
                    if (typeof cb === 'function') cb(true);
                } else {
                    alert((r.data && r.data.error) || tr('customProduct.deleteDesignFailed', '刪除失敗'));
                    if (typeof cb === 'function') cb(false);
                }
            }).catch(function () {
                alert(tr('customProduct.deleteDesignFailed', '刪除失敗'));
                if (typeof cb === 'function') cb(false);
            });
        });
    }

    function attachPastMaterialComboDeleteBtn($cell, comboId) {
        if (!comboId || !$cell || !$cell.length) return;
        var label = tr('customProduct.deleteDesign', '刪除');
        var $del = $('<button type="button" class="past-item-delete" aria-label="' + label + '" title="' + label + '">×</button>');
        $del.on('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            deleteMaterialComboById(comboId, function (ok) {
                if (!ok) return;
                $cell.remove();
            });
        });
        $cell.append($del);
    }

    function deletePrintAssetById(printId, cb) {
        if (!printId) return;
        if (!confirm(tr('customProduct.deletePrintConfirm', '確定要刪除此印花？刪除後無法復原。'))) return;
        getAuthToken(function (token) {
            if (!token) {
                alert(tr('customProduct.loginToViewHistory', '請先登入'));
                return;
            }
            fetch('/api/me/print-generations/' + encodeURIComponent(printId), {
                method: 'DELETE',
                headers: { 'Authorization': 'Bearer ' + token }
            }).then(function (res) {
                return res.text().then(function (text) {
                    var data = {};
                    try { data = (text && text.trim().startsWith('{')) ? JSON.parse(text) : {}; } catch (e) {}
                    return { ok: res.ok, data: data };
                });
            }).then(function (r) {
                if (r.ok && r.data && r.data.success) {
                    if (typeof cb === 'function') cb(true);
                } else {
                    alert((r.data && r.data.error) || tr('customProduct.deleteDesignFailed', '刪除失敗'));
                    if (typeof cb === 'function') cb(false);
                }
            }).catch(function () {
                alert(tr('customProduct.deleteDesignFailed', '刪除失敗'));
                if (typeof cb === 'function') cb(false);
            });
        });
    }

    function attachPastPrintDeleteBtn($cell, printId) {
        if (!printId || !$cell || !$cell.length) return;
        var label = tr('customProduct.deleteDesign', '刪除');
        var $del = $('<button type="button" class="past-item-delete" aria-label="' + label + '" title="' + label + '">×</button>');
        $del.on('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            deletePrintAssetById(printId, function (ok) {
                if (!ok) return;
                $cell.remove();
            });
        });
        $cell.append($del);
    }

    function refreshPastGeneratedGallery(optionalToken, options) {
        options = options || {};
        if (galleryActiveTab !== 'designs') {
            if (options.force) galleryPaging.fetchGen += 1;
            refreshPastGalleryAltTab(optionalToken, galleryActiveTab);
            return;
        }
        var wrap = $('#pastGeneratedGallery');
        if (!wrap.length) return;
        var myGen = ++galleryPaging.fetchGen;
        galleryPaging.offset = 0;
        galleryPaging.hasMore = false;
        galleryPaging.loading = false;
        teardownGalleryScrollObserver();
        function doFetch(token) {
            if (!token) {
                wrap.empty();
                var loginGrid = ensurePastGalleryShell(wrap, '');
                loginGrid.html(
                    '<p class="text-muted small mb-0">' + tr('customProduct.loginToViewHistory', '請登入後查看歷史生成的圖') + '</p>' +
                    '<button type="button" class="btn btn-sm btn-outline-secondary mt-2 js-reload-history"><i class="fas fa-sync-alt me-1"></i>' + tr('customProduct.reload', '重新載入') + '</button>'
                );
                updatePastGalleryTabsActive(galleryActiveTab);
                $('#generatedImagePlaceholder').hide();
                return;
            }
            var sessionThumbs = [];
            wrap.find('.past-item[href^="data:"]').each(function () {
                var href = $(this).attr('href');
                var prompt = $(this).attr('data-prompt') || $(this).attr('title') || '';
                var seed = $(this).attr('data-seed') || '';
                if (href) sessionThumbs.push({ href: href, prompt: prompt, seed: seed });
            });

            function renderEmpty() {
                wrap.empty();
                var emptyGrid = ensurePastGalleryShell(wrap, galleryOwnerDisplay);
                emptyGrid.html(
                    '<p class="text-muted small mb-0">' + tr('customProduct.noHistoryYet', '尚無歷史生成的圖（儲存後的圖會保留，重整後仍可看到）') + '</p>' +
                    '<button type="button" class="btn btn-sm btn-outline-secondary mt-2 js-reload-history"><i class="fas fa-sync-alt me-1"></i>' + tr('customProduct.reload', '重新載入') + '</button>'
                );
                updatePastGalleryTabsActive('designs');
                $('#generatedImagePlaceholder').hide();
            }
            function renderLoadError() {
                wrap.empty();
                var errGrid = ensurePastGalleryShell(wrap, galleryOwnerDisplay);
                errGrid.html(
                    '<p class="text-warning small mb-0">' + tr('customProduct.loadHistoryError', '無法載入歷史，請按「重新載入」再試') + '</p>' +
                    '<button type="button" class="btn btn-sm btn-outline-secondary mt-2 js-reload-history"><i class="fas fa-sync-alt me-1"></i>' + tr('customProduct.reload', '重新載入') + '</button>'
                );
                updatePastGalleryTabsActive('designs');
                $('#generatedImagePlaceholder').hide();
            }
            function galleryIdsMatch(products) {
                if (!options.skipIfSame) return false;
                var existing = [];
                wrap.find('.past-item-wrap[data-product-id]').each(function () {
                    var id = $(this).attr('data-product-id');
                    if (id) existing.push(String(id));
                });
                if (!existing.length) return false;
                var incoming = (products || []).map(function (p) { return String(p.id); });
                if (existing.length !== incoming.length) return false;
                for (var i = 0; i < existing.length; i++) {
                    if (existing[i] !== incoming[i]) return false;
                }
                return true;
            }
            function renderGalleryPage(products, hasMore) {
                if (products && products.length > 0 && products[0].owner_display) {
                    galleryOwnerDisplay = String(products[0].owner_display).trim();
                }
                if (galleryIdsMatch(products)) {
                    galleryPaging.offset = (products || []).length;
                    syncGalleryPagingAfterFetch(hasMore, galleryPaging.offset);
                    return;
                }
                var grid = ensurePastGalleryShell(wrap, galleryOwnerDisplay);
                grid.empty().removeClass('is-promo-tab is-favorites-tab');
                updatePastGalleryTabsActive('designs');
                sessionThumbs.forEach(function (item) {
                    grid.append(buildPastItemWrapFromSession(item));
                });
                appendGalleryProducts(grid, products || [], true);
                if (sessionThumbs.length === 0 && (!products || products.length === 0)) {
                    grid.append($('<p class="text-muted small mb-0">').text(tr('customProduct.noHistoryYet', '尚無歷史生成的圖（儲存後的圖會保留，重整後仍可看到）')));
                    grid.append($('<button type="button" class="btn btn-sm btn-outline-secondary mt-2 js-reload-history"><i class="fas fa-sync-alt me-1"></i>').text(tr('customProduct.reload', '重新載入')));
                    setGallerySentinelState('hidden');
                } else {
                    galleryPaging.offset = (products || []).length;
                    syncGalleryPagingAfterFetch(hasMore, galleryPaging.offset);
                    cacheGalleryFirstPage(products || [], galleryOwnerDisplay, hasMore);
                }
                $('#generatedImagePlaceholder').hide();
            }

            fetchGalleryPage(token, 0, GALLERY_PAGE_SIZE).then(function (result) {
                if (myGen !== galleryPaging.fetchGen) return;
                if (!result.ok && result.status === 401) {
                    wrap.empty();
                    var authGrid = ensurePastGalleryShell(wrap, '');
                    authGrid.html('<p class="text-muted small mb-0">' + tr('customProduct.historyRelogin', '請重新登入後查看歷史生成的圖') + '</p>');
                    updatePastGalleryTabsActive(galleryActiveTab);
                    $('#generatedImagePlaceholder').hide();
                    return;
                }
                if (!result.ok) {
                    if (sessionThumbs.length > 0) {
                        renderGalleryPage([], false);
                    } else {
                        renderLoadError();
                    }
                    return;
                }
                var list = result.products || [];
                if (list.length > 0 && list[0].owner_display) {
                    galleryOwnerDisplay = String(list[0].owner_display).trim();
                }
                if (list.length === 0 && sessionThumbs.length === 0) {
                    renderEmpty();
                    return;
                }
                renderGalleryPage(list, result.hasMore);
            }).catch(function (err) {
                if (myGen !== galleryPaging.fetchGen) return;
                console.warn('refreshPastGeneratedGallery gallery fetch:', err);
                if (sessionThumbs.length > 0) {
                    renderGalleryPage([], false);
                } else {
                    renderLoadError();
                }
            });
        }
        if (optionalToken != null && optionalToken !== '') {
            doFetch(optionalToken);
        } else {
            getAuthToken(doFetch);
        }
    }

    // 點擊「重新載入」時再抓一次歷史
    $(document).on('click', '.js-reload-history', function () {
        invalidateGalleryCache();
        var wrap = $('#pastGeneratedGallery');
        if (wrap.length) {
            var grid = ensurePastGalleryShell(wrap, galleryOwnerDisplay);
            grid.html('<p class="text-muted small mb-0"><i class="fas fa-spinner fa-spin me-1"></i>' + tr('home.loading', '載入中…') + '</p>');
        }
        refreshPastGeneratedGallery(undefined, { force: true });
    });

    $(document).on('click', '.js-preview-enlarge', function (e) {
        e.preventDefault();
        var url = $(this).attr('src');
        if (!url) return;
        if (window.MatchdoImageLightbox) {
            window.MatchdoImageLightbox.open({ src: url, caption: tr('customProduct.thisGeneration', '') });
            return;
        }
    });

    // 點擊預覽區的生成圖：開同一 modal 放大顯示（與數位資產一致）
    $(document).on('click', '#generatedImagePreview img', function (e) {
        e.preventDefault();
        var url = $(this).attr('src');
        if (!url) return;
        var prompt = (typeof lastGeneratedPrompt !== 'undefined') ? lastGeneratedPrompt : '';
        var seed = (typeof lastGeneratedSeed !== 'undefined' && lastGeneratedSeed != null && lastGeneratedSeed !== '') ? String(lastGeneratedSeed) : '';
        var ck = ($('#imageCategoryMainSelect').val() || '').trim();
        var sk = ($('#imageCategorySubSelect').val() || '').trim();
        $('#pastItemModal').data('redesignCategoryKey', ck).data('redesignSubcategoryKey', sk);
        $('#pastItemModal').data('import-url', url || '');
        if (window.i18n && typeof window.i18n.applyPage === 'function') window.i18n.applyPage();
        $('#pastItemModalLabel').text(prompt ? (prompt.length > 50 ? prompt.substring(0, 50) + '…' : prompt) : tr('customProduct.pastItemModalTitle', '設計稿'));
        var inner = document.getElementById('pastItemModalBodyInner');
        if (inner) inner.innerHTML = url ? '<img src="' + String(url).replace(/"/g, '&quot;') + '" alt="">' : '';
        $('#pastItemModalPrompt').text(prompt || tr('customProduct.noneValue', '（無）'));
        $('#pastItemModalSeed').text(seed || tr('customProduct.noneValue', '（無）'));
        $('#pastItemModalOwner').text(tr('customProduct.thisGeneration', '本次生成'));
        var genRefList = getActiveRefSourcesList();
        $('#pastItemModal').data('pastModalRefSources', genRefList).data('pastModalOwnerDisplay', '__this_generation__');
        applyPastItemModalRefSources(genRefList);
        $('#pastItemModalShowSection').addClass('d-none');
        $('#pastItemModalDelete').addClass('d-none').removeData('product-id').removeData('source-wrap');
        var findVendorUrl = resolvePastItemFindVendorUrl(genRefList, ck, sk);
        applyPastItemModalFindVendorLink(findVendorUrl);
        showBootstrapModal(document.getElementById('pastItemModal'));
    });

    // 點擊歷史縮圖：與首頁一致 — 大圖、底部疊加提示詞/SEED/帳號、前往連結+關閉
    $(document).on('click', '.past-item', function (e) {
        e.preventDefault();
        var wrap = $(this).closest('.past-item-wrap');
        if (!wrap.length) return;
        var url = readPastItemImageUrl(wrap);
        var prompt = wrap.attr('data-prompt') || '';
        var seed = wrap.attr('data-seed') || '';
        var ownerDisplay = wrap.attr('data-owner-display') || '';
        var productId = wrap.attr('data-product-id') || '';
        var showOnHomepage = wrap.attr('data-show-on-homepage') === '1';
        var comboRaw = wrap.attr('data-material-combo') || '';
        var isPrintAsset = wrap.attr('data-print-asset') === '1';
        $('#pastItemModal').data('import-url', url || '').data('material-combo', comboRaw).data('print-asset', isPrintAsset ? '1' : '');
        $('#pastItemModal').data('redesignCategoryKey', wrap.attr('data-category-key') || '').data('redesignSubcategoryKey', wrap.attr('data-subcategory-key') || '');
        if (window.i18n && typeof window.i18n.applyPage === 'function') window.i18n.applyPage();
        $('#pastItemModalLabel').text(prompt ? (prompt.length > 50 ? prompt.substring(0, 50) + '…' : prompt) : tr('customProduct.pastItemModalTitle', '設計稿'));
        var inner = document.getElementById('pastItemModalBodyInner');
        if (inner) {
            inner.innerHTML = url ? '<img src="' + (url.replace(/"/g, '&quot;')) + '" alt="">' : '<p class="text-muted py-4 mb-0">' + tr('home.noImage', '無圖片') + '</p>';
        }
        $('#pastItemModalPrompt').text(prompt || tr('customProduct.noneValue', '（無）'));
        $('#pastItemModalSeed').text(seed || tr('customProduct.noneValue', '（無）'));
        $('#pastItemModalOwner').text(ownerDisplay || tf('customProduct.pastOwnerGenerationWrap', '（{label}）', { label: tr('customProduct.thisGeneration', '本次生成') }));
        var refSourcesList = readPastItemRefSources(wrap);
        $('#pastItemModal').data('pastModalRefSources', refSourcesList).data('pastModalOwnerDisplay', ownerDisplay || '');
        applyPastItemModalRefSources(Array.isArray(refSourcesList) ? refSourcesList : []);
        var $showSection = $('#pastItemModalShowSection');
        var $checkbox = $('#pastItemModalShowOnHomepage');
        var catKey = (wrap.attr('data-category-key') || '').trim();
        var subKey = (wrap.attr('data-subcategory-key') || '').trim();
        var findVendorUrl = resolvePastItemFindVendorUrl(refSourcesList, catKey, subKey);
        applyPastItemModalFindVendorLink(findVendorUrl);
        if (productId) {
            $showSection.removeClass('d-none');
            $('#pastItemModalDelete').removeClass('d-none').data('product-id', productId).data('source-wrap', wrap);
            var applyShowCheckbox = function (canControl) {
                if (canControl) {
                    $checkbox.prop('checked', showOnHomepage).prop('disabled', false).data('product-id', productId).data('source-wrap', wrap);
                    $('#pastItemModalShowOnHomepageHint').text(tr('customProduct.paidUserShowHint', '付費會員可取消勾選；未勾選的設計稿不會出現在首頁媒體牆')).css('color', '');
                } else {
                    $checkbox.prop('checked', true).prop('disabled', true).data('product-id', productId).data('source-wrap', wrap);
                    $('#pastItemModalShowOnHomepageHint').text(tr('customProduct.freeUserShowHint', '免費用戶預設展示在首頁，無法取消')).css('color', '');
                }
            };
            if (typeof canControlDesignShowOnHomepage === 'function') {
                canControlDesignShowOnHomepage().then(applyShowCheckbox).catch(function () { applyShowCheckbox(false); });
            } else {
                applyShowCheckbox(false);
            }
        } else {
            $showSection.addClass('d-none');
            $checkbox.removeData('product-id').removeData('source-wrap');
            $('#pastItemModalDelete').addClass('d-none').removeData('product-id').removeData('source-wrap');
        }
        showBootstrapModal(document.getElementById('pastItemModal'));
    });

    $(document).on('click', '#pastItemModal .past-ref-asset-link', function (e) {
        var img = this.querySelector('img');
        var src = img ? String(img.currentSrc || img.src || '').trim() : '';
        if (!src) return;
        e.preventDefault();
        e.stopPropagation();
        var cap = String(this.getAttribute('title') || '').trim();
        openImageLightbox(src, cap);
    });

    $(document).on('click', '#pastItemModalAddRef', function () {
        var url = ($('#pastItemModal').data('import-url') || '').trim();
        if (!url) return;
        var comboRaw = ($('#pastItemModal').data('material-combo') || '').trim();
        var combo = null;
        if (comboRaw) {
            try { combo = JSON.parse(comboRaw); } catch (e) { combo = null; }
        }
        var isPrint = $('#pastItemModal').data('print-asset') === '1';
        var targetKey = refIntentActiveTab || 'prototype';
        if (combo && combo.main && getRefSlotDef('material')) targetKey = 'material';
        else if (isPrint && getRefSlotDef('pattern_print')) targetKey = 'pattern_print';
        importDigitalAssetToRefSlot(targetKey, {
            url: url,
            title: ($('#pastItemModalPrompt').text() || '').trim(),
            sourceType: combo ? 'material_combo' : (isPrint ? 'print' : 'digital_asset'),
            material_combo: combo
        });
        var modalEl = document.getElementById('pastItemModal');
        if (modalEl && typeof hideBootstrapModal === 'function') hideBootstrapModal(modalEl);
    });

    $(document).on('click', '#pastItemModalDelete', function () {
        var productId = $(this).data('product-id');
        var wrap = $(this).data('source-wrap');
        deleteCustomProductById(productId, function (ok) {
            if (!ok) return;
            if (wrap && wrap.length) wrap.remove();
            refillGallerySlotAfterDelete();
            var modalEl = document.getElementById('pastItemModal');
            if (modalEl && typeof hideBootstrapModal === 'function') hideBootstrapModal(modalEl);
        });
    });

    // 「找廠商訂製」：先送追蹤再開新分頁（原連結為 target="_blank"）
    $(document).on('click', '#pastItemModalLink', function (e) {
        var href = $(this).attr('href');
        if (href && href !== '#') {
            e.preventDefault();
            trackDesignAction('find_vendor');
            window.open(href, '_blank', 'noopener');
        }
    });

    // 「再設計」：帶當前圖與原圖分類到設計頁並設為第一張參考圖、預設分類（可改）
    $(document).on('click', '#pastItemModalRedesign', function () {
        var img = $('#pastItemModalBodyInner img').attr('src');
        if (img) {
            try {
                sessionStorage.setItem('redesignImageUrl', img);
                var ck = ($('#pastItemModal').data('redesignCategoryKey') || '').trim();
                var sk = ($('#pastItemModal').data('redesignSubcategoryKey') || '').trim();
                sessionStorage.setItem('redesignCategoryKey', ck);
                sessionStorage.setItem('redesignSubcategoryKey', sk);
            } catch (e) {}
            window.location.href = '/custom-product.html';
        }
    });

    // 「實境模擬」：帶當前圖到實境模擬 Tab 的圖片預覽格
    $(document).on('click', '#pastItemModalSceneSim', function () {
        var img = $('#pastItemModalBodyInner img').attr('src');
        if (img) {
            try { sessionStorage.setItem('sceneSimImageUrl', img); } catch (e) {}
            window.location.href = '/custom-product.html?tab=scene-sim';
        }
    });

    // 「展示在首頁」勾選變更（設計區 + 歷史 modal 共用 PATCH）
    $(document).on('change', '#designShowOnHomepage', function () {
        $(this).data('userTouched', true);
        var checked = $(this).prop('checked');
        var $hint = $('#designShowOnHomepageHint');
        if (lastGeneratedProductId) {
            patchDesignShowOnHomepage(lastGeneratedProductId, checked).then(function (ok) {
                if (ok && $hint.length) {
                    $hint.text(checked ? tr('myCustomProducts.promoShowOnHomeOn', '已設定為展示在首頁') : tr('myCustomProducts.promoShowOnHomeOff', '已取消展示在首頁')).css('color', 'var(--bs-success)');
                } else if (!ok && $hint.length) {
                    $hint.text(tr('customProduct.updateFailedRetry', '更新失敗，請稍後再試')).css('color', 'var(--bs-danger)');
                }
            });
        }
    });

    $(document).on('change', '#pastItemModalShowOnHomepage', function () {
        var productId = $(this).data('product-id');
        var wrap = $(this).data('source-wrap');
        if (!productId || !wrap || !wrap.length) return;
        var checked = $(this).prop('checked');
        getAuthToken(function (token) {
            if (!token) return;
            var url = '/api/custom-products/' + productId + '?show_on_homepage=' + (checked ? 'true' : 'false');
            fetch(url, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
                body: JSON.stringify({ show_on_homepage: checked })
            }).then(function (r) { return r.json().then(function (data) { return { ok: r.ok, status: r.status, data: data }; }); }).then(function (res) {
                if (res.ok) {
                    wrap.attr('data-show-on-homepage', checked ? '1' : '0');
                    $('#pastItemModalShowOnHomepageHint').text(checked ? tr('myCustomProducts.promoShowOnHomeOn', '已設定為展示在首頁') : tr('myCustomProducts.promoShowOnHomeOff', '已取消展示在首頁')).css('color', 'var(--bs-success)');
                } else {
                    var errMsg = (res.data && res.data.error) ? res.data.error : tr('myCustomProducts.updateFailed', '更新失敗');
                    if (res.status === 503) errMsg = res.data && res.data.error ? res.data.error : errMsg;
                    $('#pastItemModalShowOnHomepageHint').text(errMsg).css('color', 'var(--bs-danger)');
                }
            }).catch(function () {
                $('#pastItemModalShowOnHomepageHint').text(tr('embedSim.networkError', '網路錯誤，請稍後再試')).css('color', 'var(--bs-danger)');
            });
        });
    });

    // 有結果時：把本次生成的圖新增為縮圖（可點擊放大），插在歷史區最前面；與歷史列表一致，點擊開 modal 顯示大圖+提示詞/SEED/帳號
    function addGeneratedThumbnailToGallery(imageDataUrl, prompt, seed) {
        try {
            if (!imageDataUrl) return;
            var wrap = $('#pastGeneratedGallery');
            if (!wrap.length) return;
            var promptStr = (prompt != null && String(prompt).trim()) ? String(prompt).trim() : '';
            var seedStr = (seed != null && seed !== '') ? String(seed) : '';
            var tip = (promptStr ? promptStr.replace(/"/g, '&quot;').replace(/</g, '&lt;').substring(0, 200) : '') || tr('customProduct.thisGenerationZoom', '本次生成（點擊放大）');
            if (seedStr) tip += gallerySeedSuffix(seedStr);
            var ck = ($('#imageCategoryMainSelect').val() || '').trim();
            var sk = ($('#imageCategorySubSelect').val() || '').trim();
            var rs = [];
            try { rs = getActiveRefSourcesList() || []; } catch (e) { rs = []; }
            var $cell = $('<div class="past-item-wrap"></div>').attr({
                'data-prompt': promptStr,
                'data-seed': seedStr,
                'data-owner-display': '',
                'data-category-key': ck,
                'data-subcategory-key': sk
            });
            attachPastItemImageUrl($cell, imageDataUrl);
            attachPastItemRefSources($cell, rs);
            $cell.append($('<a class="past-item" href="#" role="button">').attr('title', tip).append($('<img>').attr({ src: imageDataUrl, alt: '' })));
            var caption = (promptStr ? promptStr.substring(0, 80) : tr('customProduct.thisGeneration', '本次生成')) + gallerySeedSuffix(seedStr);
            $cell.append($('<p class="past-item-caption text-muted small mb-0">').text(caption));
            var inner = wrap.find('.past-gallery-inner');
            if (!inner.length) {
                inner = ensurePastGalleryShell(wrap, '');
            }
            inner.find('p.text-muted').remove();
            inner.prepend($cell);
            $('#generatedImagePlaceholder').hide();
        } catch (err) {
            console.warn('addGeneratedThumbnailToGallery:', err);
        }
    }

    // 從 sessionStorage 快取渲染縮圖（切回頁面時先顯示，再背景更新）
    function renderGalleryFromCache(wrap, cached) {
        if (!wrap || !wrap.length || !cached || !cached.products || galleryActiveTab !== 'designs') return;
        var products = (cached.products || []).filter(function (p) { return !!galleryProductImageUrl(p); });
        var ownerDisplay = (cached.ownerDisplay && String(cached.ownerDisplay).trim()) ? String(cached.ownerDisplay).trim() : '';
        if (ownerDisplay) galleryOwnerDisplay = ownerDisplay;
        var grid = ensurePastGalleryShell(wrap, ownerDisplay);
        grid.empty().removeClass('is-promo-tab is-favorites-tab');
        updatePastGalleryTabsActive('designs');
        appendGalleryProducts(grid, products, true);
        galleryPaging.offset = products.length;
        galleryPaging.hasMore = !!cached.hasMore;
        galleryPaging.loading = false;
        if (galleryPaging.hasMore) {
            setGallerySentinelState('idle');
            teardownGalleryScrollObserver();
            galleryPaging.observeTimer = setTimeout(function () {
                galleryPaging.observeTimer = null;
                if (galleryPaging.hasMore && !galleryPaging.loading) ensureGalleryScrollObserver();
            }, 500);
        } else {
            setGallerySentinelState('hidden');
        }
        if (products.length === 0) {
            grid.append($('<p class="text-muted small mb-0">').text(tr('customProduct.noHistoryYet', '尚無歷史生成的圖（儲存後的圖會保留，重整後仍可看到）')));
            grid.append($('<button type="button" class="btn btn-sm btn-outline-secondary mt-2 js-reload-history"><i class="fas fa-sync-alt me-1"></i>').text(tr('customProduct.reload', '重新載入')));
        }
        $('#generatedImagePlaceholder').hide();
    }

    // 有 token 才載入歷史（token 可來自 Auth 回調的 session.access_token，避免搶跑）
    function tryLoadHistoryWhenAuthReady(optionalToken, forceReload) {
        if (galleryHistoryBootstrapped && !forceReload) return;
        function run(token) {
            if (!token) {
                var wrap = $('#pastGeneratedGallery');
                wrap.empty();
                var loginGrid = ensurePastGalleryShell(wrap, '');
                loginGrid.html(
                    '<p class="text-muted small mb-0">' + tr('customProduct.loginToViewHistory', '請登入後查看歷史生成的圖') + '</p>' +
                    '<button type="button" class="btn btn-sm btn-outline-secondary mt-2 js-reload-history"><i class="fas fa-sync-alt me-1"></i>' + tr('customProduct.reload', '重新載入') + '</button>'
                );
                updatePastGalleryTabsActive(galleryActiveTab);
                $('#generatedImagePlaceholder').hide();
                return;
            }
            if (!forceReload) galleryHistoryBootstrapped = true;
            var wrap = $('#pastGeneratedGallery');
            var cached = null;
            if (galleryActiveTab === 'designs') {
                try {
                    var raw = sessionStorage.getItem(GALLERY_CACHE_KEY);
                    if (raw) {
                        var parsed = JSON.parse(raw);
                        if (parsed && parsed.ts && (Date.now() - parsed.ts) < GALLERY_CACHE_MAX_AGE_MS) cached = parsed;
                    }
                } catch (e) {}
            }
            if (cached && !forceReload) {
                renderGalleryFromCache(wrap, cached);
                return;
            }
            if (!cached) {
                wrap.empty();
                var loadingGrid = ensurePastGalleryShell(wrap, galleryOwnerDisplay);
                loadingGrid.html('<p class="text-muted small mb-0"><i class="fas fa-spinner fa-spin me-1"></i>' + tr('home.loading', '載入中…') + '</p>');
                updatePastGalleryTabsActive(galleryActiveTab);
            }
            $('#generatedImagePlaceholder').hide();
            refreshPastGeneratedGallery(token, forceReload ? {} : { skipIfSame: false });
        }
        if (optionalToken) {
            run(optionalToken);
        } else {
            getAuthToken(run);
        }
    }

    // 先顯示載入中，等 Auth 有 session 再抓歷史
    (function () {
        var wrap = $('#pastGeneratedGallery');
        wrap.empty();
        var loadingGrid = ensurePastGalleryShell(wrap, '');
        loadingGrid.html('<p class="text-muted small mb-0"><i class="fas fa-spinner fa-spin me-1"></i>' + tr('home.loading', '載入中…') + '</p>');
        updatePastGalleryTabsActive('designs');
    })();
    $('#generatedImagePlaceholder').hide();

    // 避免切換視窗時重複載入：Supabase 在分頁重新可見時會觸發 TOKEN_REFRESHED / 有時 INITIAL_SESSION，不要因此清空並重抓歷史
    var historyLoadedOnce = false;
    var supabaseAuth = (window.__supabaseClient || window.supabaseClient || {}).auth;
    if (supabaseAuth && typeof supabaseAuth.onAuthStateChange === 'function') {
        supabaseAuth.onAuthStateChange(function (event, session) {
            if (event === 'TOKEN_REFRESHED') return;
            if (event === 'INITIAL_SESSION' && historyLoadedOnce) return;
            if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
                historyLoadedOnce = true;
                initDesignShowOnHomepageControl();
                if (session && session.access_token) {
                    tryLoadHistoryWhenAuthReady(session.access_token);
                } else {
                    tryLoadHistoryWhenAuthReady();
                }
            }
        });
    }
    getAuthToken(function (token) {
        if (token && !galleryHistoryBootstrapped) {
            historyLoadedOnce = true;
            tryLoadHistoryWhenAuthReady(token);
        }
    });

    // ----- 實境模擬 Tab -----
    function setSceneSimPreview(url) {
        var $img = $('#sceneSimPreviewImg');
        var $hint = $('#sceneSimPreviewWrap .scene-sim-preview-hint');
        if (!url || !url.trim()) {
            $img.addClass('d-none').attr('src', '');
            $hint.removeClass('d-none');
            return;
        }
        $img.attr('src', url).removeClass('d-none');
        $hint.addClass('d-none');
    }
    function getSceneSimPreviewUrl() {
        var src = $('#sceneSimPreviewImg').attr('src');
        return (src && src.trim()) ? src.trim() : '';
    }
    function getDesignedProductImageUrl() {
        if (lastGeneratedImageUrl) return lastGeneratedImageUrl;
        if (generatedImageData && typeof generatedImageData === 'string' && generatedImageData.indexOf('data:') === 0) {
            return generatedImageData;
        }
        var previewImg = $('#generatedImagePreview img').attr('src');
        if (previewImg && String(previewImg).trim()) return String(previewImg).trim();
        return '';
    }
    function syncSceneSimProductFromDesign() {
        if (getSceneSimPreviewUrl()) return;
        var url = getDesignedProductImageUrl();
        if (url) setSceneSimPreview(url);
    }
    function ensurePromoCameraEmbedLoaded() {
        var frame = document.getElementById('promoCameraEmbedFrame');
        if (!frame || frame.getAttribute('data-loaded') === '1') return;
        var lang = (window.i18n && window.i18n.getLang && window.i18n.getLang() === 'en') ? '&lang=en' : '';
        var mobile = window.matchMedia && window.matchMedia('(max-width: 991px)').matches;
        frame.src = mobile
            ? ('/promo-camera-app?embed=design' + lang)
            : ('/promo-camera?embed=design' + lang);
        frame.setAttribute('data-loaded', '1');
    }
    // 設計工具獨立 path（TAB 必須連到這些網址，不是 custom-product.html?tab=）
    function getTabParamFromButtonId(buttonId) {
        if (buttonId === 'tab-product-design') return 'product-design';
        if (buttonId === 'tab-vendor-styles') return 'vendor-styles';
        if (buttonId === 'tab-official-templates') return 'official-templates';
        if (buttonId === 'tab-material-combo') return 'material-combo';
        if (buttonId === 'tab-print-asset') return 'print-asset';
        if (buttonId === 'tab-scene-sim') return 'scene-sim';
        if (buttonId === 'tab-pattern-extract') return 'pattern-extract';
        if (buttonId === 'tab-design-to-physical') return 'design-to-physical';
        if (buttonId === 'tab-promo-image') return 'promo-image';
        if (buttonId === 'tab-promo-camera') return 'promo-camera';
        return 'product-design';
    }
    function getTabButtonIdFromParam(param) {
        if (param === 'vendor-styles') return 'tab-vendor-styles';
        if (param === 'official-templates') return 'tab-official-templates';
        if (param === 'material-combo') return 'tab-material-combo';
        if (param === 'print-asset') return 'tab-print-asset';
        if (param === 'scene-sim') return 'tab-scene-sim';
        if (param === 'pattern-extract') return 'tab-pattern-extract';
        if (param === 'design-to-physical') return 'tab-design-to-physical';
        if (param === 'promo-image') return 'tab-promo-image';
        if (param === 'promo-camera') return 'tab-promo-camera';
        return 'tab-product-design';
    }
    function getDesignCategoryQueryParams() {
        var params = new URLSearchParams();
        var loc = new URLSearchParams(window.location.search || '');
        var mainKey = ($('#imageCategoryMainSelect').val() || '').trim() || (loc.get('category_key') || '').trim();
        var subKey = ($('#imageCategorySubSelect').val() || '').trim() || (loc.get('subcategory_key') || '').trim();
        if (mainKey) params.set('category_key', mainKey);
        if (subKey) params.set('subcategory_key', subKey);
        ['lang', 'prototype_asset_id', 'vendor_asset_id', 'official'].forEach(function (k) {
            var v = (loc.get(k) || '').trim();
            if (v) params.set(k, v);
        });
        return params;
    }
    function getIndependentPathForTab(tabParam) {
        if (tabParam === 'vendor-styles') return '/vendor-styles/';
        if (tabParam === 'official-templates') return '/official-templates/';
        if (tabParam === 'material-combo') return '/client/material-dual-color.html?return=design';
        if (tabParam === 'print-asset') return '/client/print-asset.html';
        if (tabParam === 'pattern-extract') return '/pattern-extract/';
        if (tabParam === 'design-to-physical') return '/design-to-physical/';
        if (tabParam === 'scene-sim') return '/scene-sim/';
        if (tabParam === 'promo-image') return '/promo-image/';
        if (tabParam === 'promo-camera') {
            var mobile = window.matchMedia && window.matchMedia('(max-width: 991px)').matches;
            return mobile ? '/promo-camera-app' : '/promo-camera';
        }
        return '/custom-product.html';
    }
    function buildIndependentUrlForTab(tabParam) {
        var path = getIndependentPathForTab(tabParam);
        var params = getDesignCategoryQueryParams();
        var q = params.toString();
        return q ? (path + (path.indexOf('?') >= 0 ? '&' : '?') + q) : path;
    }
    function getTabParamFromPathname() {
        var p = String(window.location.pathname || '').replace(/\/$/, '') || '';
        if (p === '/pattern-extract') return 'pattern-extract';
        if (p === '/design-to-physical') return 'design-to-physical';
        if (p === '/scene-sim') return 'scene-sim';
        if (p === '/promo-image') return 'promo-image';
        if (p === '/promo-camera' || p === '/promo-camera-app') return 'promo-camera';
        if (p === '/vendor-styles') return 'vendor-styles';
        if (p === '/official-templates') return 'official-templates';
        if (p.includes('material-dual-color')) return 'material-combo';
        if (p.includes('print-asset')) return 'print-asset';
        if (/custom-product\.html$/i.test(p)) {
            var t = (new URLSearchParams(window.location.search).get('tab') || 'product-design').trim();
            if (t === 'product-design' || t === 'vendor-styles' || t === 'scene-sim' || t === 'pattern-extract' || t === 'design-to-physical' || t === 'promo-image' || t === 'promo-camera') return t;
            return 'product-design';
        }
        return 'product-design';
    }
    function buildUrlForTab(tabParam) {
        return buildIndependentUrlForTab(tabParam);
    }
    function syncMediaWallGenLink() {
        if (!window.MatchdoMediaWallGenLinks) return;
        var el = document.getElementById('mwGenWallLinkWrap');
        if (!el) return;
        var key = window.MatchdoMediaWallGenLinks.catalogKeyFromDesignPath();
        window.MatchdoMediaWallGenLinks.renderGenToWallLink(el, key);
    }
    function syncDesignTabLinkHrefs() {
        ['product-design', 'vendor-styles', 'official-templates', 'material-combo', 'print-asset', 'pattern-extract', 'design-to-physical', 'scene-sim', 'promo-image', 'promo-camera'].forEach(function (tabParam) {
            var el = document.getElementById(getTabButtonIdFromParam(tabParam));
            if (el && el.tagName === 'A') el.setAttribute('href', buildIndependentUrlForTab(tabParam));
        });
        var camLink = document.querySelector('.promo-camera-link a[href]');
        if (camLink) camLink.setAttribute('href', buildIndependentUrlForTab('promo-camera'));
    }
    function syncDesignTabActiveUi(tabParam) {
        $('#designTabGroups .nav-link').removeClass('active').attr('aria-selected', 'false');
        var tabId = getTabButtonIdFromParam(tabParam);
        var tabEl = document.getElementById(tabId);
        if (tabEl) {
            $(tabEl).addClass('active').attr('aria-selected', 'true');
        }
        var titles = {
            'product-design': tr('customProduct.pageTitle', '產品設計'),
            'pattern-extract': tr('customProduct.patternExtractTab', '圖樣提取'),
            'design-to-physical': tr('customProduct.designToPhysicalTab', '設計轉實物'),
            'scene-sim': tr('home.sceneSim', '實境模擬'),
            'promo-image': tr('customProduct.promoImageTab', '情境圖')
        };
        if (titles[tabParam] && document.title) {
            var suffix = (window.i18n && window.i18n.getLang && window.i18n.getLang() === 'en') ? ' - MATCHDO' : ' - MATCHDO 合做';
            document.title = titles[tabParam] + suffix;
        }
    }
    var suppressTabHistoryWrite = false;
    function applyTabFromUrl() {
        var tabParam = getTabParamFromPathname();
        // 廠商／官方／商攝為站外獨立頁；若誤留在殼上則導走
        if (tabParam === 'vendor-styles' || tabParam === 'official-templates' || tabParam === 'material-combo' || tabParam === 'print-asset' || tabParam === 'promo-camera') {
            window.location.replace(buildIndependentUrlForTab(tabParam));
            return;
        }
        var tabId = getTabButtonIdFromParam(tabParam);
        var tabEl = document.getElementById(tabId);
        suppressTabHistoryWrite = true;
        showBootstrapTab(tabEl);
        suppressTabHistoryWrite = false;
        syncDesignTabActiveUi(tabParam);
        syncDesignTabLinkHrefs();
        syncMediaWallGenLink();
        if (tabParam === 'scene-sim') {
            setTimeout(syncSceneSimProductFromDesign, 0);
        }
        if (tabParam === 'pattern-extract' && typeof updatePatternExtractResolutionDisplay === 'function') {
            setTimeout(updatePatternExtractResolutionDisplay, 0);
        }
    }
    function updateUrlForTab(tabParam, usePush) {
        if (suppressTabHistoryWrite) return buildUrlForTab(tabParam);
        var url = buildUrlForTab(tabParam);
        var wantPath = String(getIndependentPathForTab(tabParam) || '').split('?')[0].replace(/\/$/, '');
        var curPath = String(window.location.pathname || '').replace(/\/$/, '');
        if (wantPath !== curPath) {
            window.location.assign(url);
            return url;
        }
        if (usePush && window.history && window.history.pushState) {
            window.history.pushState({ tab: tabParam }, '', url);
        } else if (window.history && window.history.replaceState) {
            window.history.replaceState({ tab: tabParam }, '', url);
        }
        return url;
    }
    // 初次載入：依獨立 path／舊 ?tab= 顯示對應面板
    applyTabFromUrl();
    function syncPastGalleryTabLabels() {
        var $tabs = $('#pastGalleryTabs');
        if (!$tabs.length) return;
        var labelByKey = {
            designs: tr('myCustomProducts.tabDesigns', '設計稿'),
            promo: tr('myCustomProducts.tabPromo', '情境圖'),
            favorites: tr('myCustomProducts.tabFavs', '我的最愛'),
            material_combo: tr('nav.materialCombination', '材料組合'),
            print: tr('myCustomProducts.tabPrint', '印花')
        };
        $tabs.find('[data-gallery-tab]').each(function () {
            var key = $(this).attr('data-gallery-tab');
            if (labelByKey[key]) $(this).text(labelByKey[key]);
        });
    }

    function getMaterialSlotComboForLocaleRefresh() {
        var g = refSlots.material;
        if (!g || !g.items || !g.items.length) return null;
        for (var i = 0; i < g.items.length; i++) {
            var it = g.items[i];
            if (it && it.source && it.source.material_combo && it.source.material_combo.main) {
                return it.source.material_combo;
            }
        }
        return null;
    }
    function refreshMaterialComboRefAddonsOnLocale() {
        var combo = getMaterialSlotComboForLocaleRefresh();
        if (combo) refSlots.material.addon = formatMaterialComboAddon(combo);
    }
    function refreshVendorStylesBrowseI18n() {
        if (!$('#panel-vendor-styles').length) return;
        syncVendorStylesBrowseModeUi();
        updateVendorStylesCategorySummary();
        if ($('#panel-vendor-styles').hasClass('active') && typeof loadVendorStylesTabList === 'function') {
            loadVendorStylesTabList();
        }
    }
    function refreshVendorPickerChromeI18n() {
        syncVendorPickerSubcategoryForAssetKind();
        updateVendorPickerPrototypeFiltersVisibility();
        updateVendorPickerLinkedLegend();
        updateVendorPickerUnsupportedScopeHint();
        updateVendorPickerPrototypeLockHint();
        var mfrId = ($('#vendorAssetsManufacturerId').val() || '').trim();
        fillVendorCatalogGroupSelect(mfrId);
        fillVendorServiceAreaSelect().catch(function () {});
        updateVendorPickerDesignCategoryDisplay();
        updateVendorPickerListPager(vendorPickerLastTotal, vendorPickerOffset, vendorPickerPageSize);
        updateVendorPickerMultiVendorHint();
        var $pickCount = $('#vendorAssetImagesPickCount');
        if ($pickCount.length && vendorAssetPickModalState) updateVendorAssetPickModalCount();
        var pickerModal = document.getElementById('vendorAssetsPickerModal');
        if (pickerModal && pickerModal.classList.contains('show') && typeof loadVendorAssetsPickerList === 'function') {
            loadVendorAssetsPickerList();
        }
    }

    function refreshDesignShellI18n() {
        if (window.i18n && typeof window.i18n.applyPage === 'function') window.i18n.applyPage();
        if (typeof window.syncCatSheetChromeI18n === 'function') window.syncCatSheetChromeI18n();
        syncDesignTabActiveUi(getTabParamFromPathname());
        syncMediaWallGenLink();
        syncVendorRefButtonLabel();
        var $galleryTitle = $('.past-gallery-title');
        if ($galleryTitle.length) $galleryTitle.text(getGalleryTitle(galleryOwnerDisplay || ''));
        syncPastGalleryTabLabels();
        if (typeof refreshMaterialComboRefAddonsOnLocale === 'function') refreshMaterialComboRefAddonsOnLocale();
        if (typeof window.__renderIntentSlots === 'function') window.__renderIntentSlots();
        if (typeof refreshVendorPickerChromeI18n === 'function') refreshVendorPickerChromeI18n();
        if (typeof refreshVendorStylesBrowseI18n === 'function') refreshVendorStylesBrowseI18n();
        if (typeof refreshGeneratedPreviewOnLocale === 'function') refreshGeneratedPreviewOnLocale();
        if (typeof refreshPastGalleryChromeOnLocale === 'function') refreshPastGalleryChromeOnLocale();
        if (typeof refreshPastItemModalOnLocale === 'function') refreshPastItemModalOnLocale();
        if (window.CustomProductSpecSummary && typeof window.CustomProductSpecSummary.refresh === 'function') {
            window.CustomProductSpecSummary.refresh();
        }
    }
    if (window.i18n && window.i18n.ready) {
        window.i18n.ready.then(refreshDesignShellI18n);
    }
    $(document).on('change', '#imageCategoryMainSelect, #imageCategorySubSelect', function () {
        syncDesignTabLinkHrefs();
    });
    // 官方／廠商切換（若殼內面板仍可見）→ 獨立列表
    $(document).on('click', '#bs-mode-official', function (e) {
        e.preventDefault();
        var params = getDesignCategoryQueryParams();
        var q = params.toString();
        window.location.assign('/official-templates/' + (q ? ('?' + q) : ''));
    });
    $(document).on('click', '#bs-mode-vendor', function (e) {
        e.preventDefault();
        window.location.assign(buildIndependentUrlForTab('vendor-styles'));
    });
    // 切換 Tab 連結：完整導向獨立網址（不再只用 ?tab= pushState）
    $('#designTabGroups').on('click', 'a[data-design-tool]', function (e) {
        var tabParam = this.getAttribute('data-design-tool') || getTabParamFromButtonId(this.id);
        if (tabParam === 'vendor-styles' || tabParam === 'official-templates') saveDesignDraftForReturn();
        var url = buildIndependentUrlForTab(tabParam);
        var wantPath = String(getIndependentPathForTab(tabParam) || '').split('?')[0].replace(/\/$/, '');
        var curPath = String(window.location.pathname || '').replace(/\/$/, '');
        if (wantPath === curPath && tabParam === getTabParamFromPathname()) {
            e.preventDefault();
            return;
        }
        // 允許正常 <a> 導航；同步帶上最新分類 query
        if (this.getAttribute('href') !== url) {
            e.preventDefault();
            window.location.assign(url);
        }
    });
    $('#designTabGroups').on('shown.bs.tab', 'button[data-bs-toggle="tab"], a[data-bs-toggle="tab"]', function (e) {
        var btn = (e.target && e.target.closest) ? e.target.closest('[id^="tab-"]') : e.target;
        var targetId = (btn && btn.id) ? btn.id : '';
        var tabParam = getTabParamFromButtonId(targetId);
        updateUrlForTab(tabParam, !suppressTabHistoryWrite);
        if (tabParam === 'pattern-extract' && typeof updatePatternExtractResolutionDisplay === 'function') {
            updatePatternExtractResolutionDisplay();
        }
        if (tabParam === 'vendor-styles') {
            vendorStylesTabOffset = 0;
            loadVendorStylesTabList();
        }
        if (tabParam === 'scene-sim') {
            syncSceneSimProductFromDesign();
        }
        if (tabParam === 'promo-camera') {
            ensurePromoCameraEmbedLoaded();
        }
    });
    // 瀏覽器前進/後退時依網址切換 Tab
    $(window).on('popstate', function () {
        applyTabFromUrl();
    });
    // 從首頁/數位資產點「實境模擬」進來：切到 Tab 並帶入圖片（保留原有邏輯，在 applyTabFromUrl 之後執行）
    (function () {
        var params = new URLSearchParams(window.location.search);
        if (params.get('tab') !== 'scene-sim') return;
        var url = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('sceneSimImageUrl') : null;
        if (url) {
            try { sessionStorage.removeItem('sceneSimImageUrl'); } catch (e) {}
            var tabEl = document.getElementById('tab-scene-sim');
            if (tabEl && typeof bootstrap !== 'undefined' && bootstrap.Tab) {
                var tab = new bootstrap.Tab(tabEl);
                tab.show();
            }
            setSceneSimPreview(url);
        }
    })();
    // 實境模擬：圖片上傳
    // 環境／人物圖：顯示在左欄並儲存 data URL
    window.sceneSimEnvImageDataUrl = null;
    function setSceneSimUploadPreview(dataUrl) {
        if (!dataUrl || !dataUrl.trim()) {
            window.sceneSimEnvImageDataUrl = null;
            $('#sceneSimUploadImg').addClass('d-none').attr('src', '');
            $('#sceneSimUploadZone').removeClass('has-image');
            return;
        }
        window.sceneSimEnvImageDataUrl = dataUrl;
        $('#sceneSimUploadImg').attr('src', dataUrl).removeClass('d-none');
        $('#sceneSimUploadZone').addClass('has-image');
    }
    $(document).on('click', '#sceneSimUploadZone', function (e) {
        if ($(e.target).closest('.scene-sim-upload-label').length) return;
        var input = document.getElementById('sceneSimFile');
        if (input) input.click();
    });
    $('#sceneSimFile').on('change', function () {
        var file = this.files && this.files[0];
        if (!file || !file.type.match(/^image\//)) return;
        var reader = new FileReader();
        reader.onload = function (e) { setSceneSimUploadPreview(e.target.result); };
        reader.readAsDataURL(file);
        this.value = '';
    });
    $('#sceneSimUploadZone').on('dragover', function (e) { e.preventDefault(); e.stopPropagation(); $(this).css('border-color', '#7A8FA3'); });
    $('#sceneSimUploadZone').on('dragleave', function (e) { e.preventDefault(); $(this).css('border-color', ''); });
    $('#sceneSimUploadZone').on('drop', function (e) {
        e.preventDefault();
        e.stopPropagation();
        $(this).css('border-color', '');
        var file = e.originalEvent && e.originalEvent.dataTransfer && e.originalEvent.dataTransfer.files && e.originalEvent.dataTransfer.files[0];
        if (!file || !file.type.match(/^image\//)) return;
        var reader = new FileReader();
        reader.onload = function (ev) { setSceneSimUploadPreview(ev.target.result); };
        reader.readAsDataURL(file);
    });
    function openAssetPickerModal(context) {
        window.assetPickerContext = context || 'sceneSim';
        if (window.i18n && typeof window.i18n.applyPage === 'function') window.i18n.applyPage();
        var pickerEl = document.getElementById('sceneSimAssetPickerModal');
        var $title = $('#sceneSimAssetPickerLabel');
        if ($title.length) {
            if (context === 'refSlot' && window.__refImportTargetSlot) {
                var slotDef = getRefSlotDef(window.__refImportTargetSlot);
                var slotLabel = slotDef ? refIntentTabLabel(slotDef) : window.__refImportTargetSlot;
                var baseTitle = tr('customProduct.selectFromDigitalAssets', '從數位資產選擇圖片');
                $title.text(baseTitle + ' → ' + slotLabel);
            } else {
                $title.text(tr('customProduct.selectFromDigitalAssets', '從數位資產選擇圖片'));
            }
        }
        showBootstrapModal(pickerEl);
        var $empty = $('#sceneSimAssetEmpty');
        var $loading = $('#sceneSimAssetLoading');
        $empty.addClass('d-none');
        $loading.removeClass('d-none');
        if (!window.MatchdoDigitalAssetPicker || typeof window.MatchdoDigitalAssetPicker.mount !== 'function') {
            $loading.addClass('d-none');
            $empty.removeClass('d-none').text(tr('customProduct.loadFailed', '無法載入'));
            return;
        }
        window.__sceneSimAssetPickerMount = window.MatchdoDigitalAssetPicker.mount({
            tabsEl: document.getElementById('sceneSimAssetPickerTabs'),
            listEl: document.getElementById('sceneSimAssetList'),
            emptyEl: document.getElementById('sceneSimAssetEmpty'),
            loadingEl: document.getElementById('sceneSimAssetLoading'),
            initialTab: (function () {
                if (context === 'refSlot' && window.__refImportTargetSlot === 'pattern_print') return 'print';
                if (context === 'refSlot' && window.__refImportTargetSlot === 'material') return 'material_combo';
                return 'designs';
            })(),
            onPick: function (pick) {
                var u = pick && pick.url;
                if (!u) return;
                var st = (pick.sourceType || 'digital_asset');
                var sid = pick.sourceId || null;
                if (window.assetPickerContext === 'refSlot') {
                    var slotKey = window.__refImportTargetSlot;
                    if (slotKey) importDigitalAssetToRefSlot(slotKey, pick);
                } else if (window.assetPickerContext === 'patternExtract') setPatternExtractPreview(u);
                else if (window.assetPickerContext === 'designToPhysical') setDesignToPhysicalPreview(u);
                else if (window.assetPickerContext === 'promoImage') {
                    if (typeof setPromoImagePreview === 'function') setPromoImagePreview(u, st, sid);
                    else if (typeof window.setPromoImagePreview === 'function') window.setPromoImagePreview(u, st, sid);
                } else setSceneSimPreview(u);
                var hideInst = getBootstrapModal(pickerEl);
                if (hideInst) hideInst.hide();
            }
        });
    }
    $('#sceneSimPreviewWrap').on('click', function () {
        openAssetPickerModal('sceneSim');
    });
    $('#patternExtractPreviewWrap').on('click', function () {
        openAssetPickerModal('patternExtract');
    });
    var sceneSimApplyInProgress = false;
    window.__sceneSimLastResultImage = null;
    function syncSceneSimApplyBtnLabel() {
        var $btn = $('#sceneSimApplyBtn');
        if (!$btn.length) return;
        if (sceneSimApplyInProgress) {
            $btn.prop('disabled', true).html('<i class="fas fa-spinner fa-spin me-2"></i><span>' +
                escapeHtmlText(tr('customProduct.sceneSimLoading', '場景配置中…')) + '</span>');
            return;
        }
        if ($btn.prop('disabled')) return;
        $btn.html('<i class="fas fa-cube me-2"></i><span data-i18n="customProduct.applyToScene">' +
            escapeHtmlText(tr('customProduct.applyToScene', '套用至實境')) + '</span>');
    }
    function refreshSceneSimResultPlaceholder() {
        if (sceneSimApplyInProgress) return;
        var $wrap = $('#sceneSimResultWrap');
        if (!$wrap.length || window.__sceneSimLastResultImage || $wrap.find('.text-danger, .text-warning').length) return;
        $wrap.html(
            '<p class="placeholder-hint mb-0 text-muted">' + escapeHtmlText(tr('customProduct.resultHere', '結果會顯示在這裡')) + '</p>' +
            '<p class="scene-sim-result-note text-muted small mt-2 mb-0">' +
            escapeHtmlText(tr('customProduct.sceneSimResultNote', '此圖不會存入數位資產，請自行下載保存。')) + '</p>'
        );
    }
    function refreshSceneSimResultArea() {
        if (sceneSimApplyInProgress) {
            var note = escapeHtmlText(tr('customProduct.sceneSimResultNote', '此圖不會存入數位資產，請自行下載保存。'));
            $('#sceneSimResultWrap').html('<p class="text-muted small mb-0">' +
                escapeHtmlText(tr('customProduct.sceneSimLoading', '場景配置中…')) + '</p>' +
                '<p class="scene-sim-result-note text-muted small mt-2 mb-0">' + note + '</p>');
            return;
        }
        if (window.__sceneSimLastResultImage) {
            renderSceneSimResult(window.__sceneSimLastResultImage);
            return;
        }
        refreshSceneSimResultPlaceholder();
    }
    // 實境模擬結果：只顯示圖＋下載按鈕，不存入數位資產
    function renderSceneSimResult(imageDataUrl) {
        if (!imageDataUrl) return;
        window.__sceneSimLastResultImage = imageDataUrl;
        var wrap = $('#sceneSimResultWrap');
        var noteText = tr('customProduct.sceneSimResultNote', '此圖不會存入數位資產，請自行下載保存。');
        var note = '<p class="scene-sim-result-note text-muted small mt-2 mb-0">' + noteText + '</p>';
        var resultLabel = tr('customProduct.sceneSimResult', '實境模擬結果');
        var $inner = $('<div class="scene-sim-result-inner"></div>');
        $inner.append($('<img>').attr('src', imageDataUrl).attr('alt', resultLabel).addClass('img-fluid rounded').css('maxWidth', '100%'));
        var $btn = $('<a href="#" class="btn btn-sm btn-outline-primary mt-2"><i class="fas fa-download me-1"></i>' + tr('customProduct.downloadImage', '下載圖片') + '</a>');
        $btn.on('click', function (e) {
            e.preventDefault();
            try {
                var dataUrl = (imageDataUrl || '');
                var mimeMatch = dataUrl.match(/^data:image\/(jpeg|jpg|png);base64,/i);
                var ext = (mimeMatch && mimeMatch[1]) ? (mimeMatch[1].toLowerCase() === 'png' ? 'png' : 'jpg') : 'jpg';
                var mime = ext === 'png' ? 'image/png' : 'image/jpeg';
                var base64 = dataUrl.split(',')[1];
                if (!base64) return;
                var bin = atob(base64);
                var arr = new Uint8Array(bin.length);
                for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
                var blob = new Blob([arr], { type: mime });
                var url = URL.createObjectURL(blob);
                var a = document.createElement('a');
                a.href = url;
                a.download = resultLabel + '.' + ext;
                a.click();
                URL.revokeObjectURL(url);
            } catch (err) { console.warn(err); }
        });
        $inner.append($btn).append(note);
        wrap.html('').append($inner);
    }

    // 「套用至實境」：呼叫 API 生圖，結果用 renderSceneSimResult 顯示
    $('#sceneSimApplyBtn').on('click', function () {
        var envUrl = window.sceneSimEnvImageDataUrl || '';
        var productUrl = getSceneSimPreviewUrl();
        if (!envUrl) {
            alert(tr('customProduct.sceneSimNeedEnvImage', '請上傳環境或人物圖片（左欄）'));
            return;
        }
        if (!productUrl) {
            alert(tr('customProduct.sceneSimNeedProductImage', '請選擇產品圖片（右欄，可點擊從數位資產選擇）'));
            return;
        }
        var $btn = $('#sceneSimApplyBtn');
        var $wrap = $('#sceneSimResultWrap');
        var prompt = ($('#sceneSimPrompt').val() || '').trim();
        sceneSimApplyInProgress = true;
        window.__sceneSimLastResultImage = null;
        syncSceneSimApplyBtnLabel();
        $wrap.html('<p class="text-muted small mb-0">' + escapeHtmlText(tr('customProduct.sceneSimLoading', '場景配置中…')) + '</p><p class="scene-sim-result-note text-muted small mt-2 mb-0">' + escapeHtmlText(tr('customProduct.sceneSimResultNote', '此圖不會存入數位資產，請自行下載保存。')) + '</p>');
        var headers = { 'Content-Type': 'application/json' };
        Promise.resolve().then(function () {
            if (typeof window.AuthService !== 'undefined' && typeof window.AuthService.getSession === 'function') {
                return window.AuthService.getSession();
            }
            return null;
        }).then(function (session) {
            if (session && session.access_token) headers['Authorization'] = 'Bearer ' + session.access_token;
            return fetch('/api/scene-simulate', {
                method: 'POST',
                headers: headers,
                body: JSON.stringify({
                    environmentImage: envUrl,
                    productImage: productUrl,
                    prompt: prompt
                })
            });
        }).then(function (r) { return r.json().then(function (data) { return { ok: r.ok, status: r.status, data: data }; }); })
            .then(function (result) {
                sceneSimApplyInProgress = false;
                $btn.prop('disabled', false);
                syncSceneSimApplyBtnLabel();
                var data = result.data;
                var noteHtml = '<p class="scene-sim-result-note text-muted small mt-2 mb-0">' + escapeHtmlText(tr('customProduct.sceneSimResultNote', '此圖不會存入數位資產，請自行下載保存。')) + '</p>';
                if (result.status === 401) {
                    $wrap.html('<p class="text-warning small mb-0">' + escapeHtmlText(tr('customProduct.loginToSelectAssets', '請先登入')) + '</p>' + noteHtml);
                    return;
                }
                if (result.status === 402) {
                    $wrap.html('<p class="text-danger small mb-0">' + escapeHtmlText(tf('customProduct.sceneSimInsufficientPoints', '點數不足（需要 {required} 點，目前餘額 {balance} 點）', {
                        required: data.required || designPagePointsHints.sceneSimulate || 20,
                        balance: data.balance != null ? data.balance : 0
                    })) + '</p>' + noteHtml);
                    return;
                }
                if (data.success && data.imageData) {
                    renderSceneSimResult(data.imageData);
                } else {
                    $wrap.html('<p class="text-danger small mb-0">' + escapeHtmlText(data.error || tr('customProduct.sceneSimFail', '實境模擬失敗')) + '</p>' + noteHtml);
                }
            })
            .catch(function (err) {
                sceneSimApplyInProgress = false;
                $btn.prop('disabled', false);
                syncSceneSimApplyBtnLabel();
                $wrap.html('<p class="text-danger small mb-0">' + escapeHtmlText(tr('customProduct.sceneSimFail', '實境模擬失敗')) + '</p><p class="scene-sim-result-note text-muted small mt-2 mb-0">' + escapeHtmlText(tr('customProduct.sceneSimResultNote', '此圖不會存入數位資產，請自行下載保存。')) + '</p>');
                console.warn('scene-simulate:', err);
            });
    });

    // ----- 圖樣提取 Tab（單張圖上傳、選填提示詞、可選無縫拼接、Size Mode） -----
    window.patternExtractImageDataUrl = null;
    window.patternExtractImageDimensions = { w: 1024, h: 1024 };
    // 各比例預設解析度均為 1 MP 總像素（1,048,576），與 1:1 同為 20 點
    var PATTERN_EXTRACT_ASPECT_MAP = {
        '1:1': [1024, 1024],   // 1024*1024 = 1,048,576
        '16:9': [1368, 768],   // 1368*768 = 1,050,624 ≈ 1 MP
        '9:16': [768, 1368],   // 768*1368 = 1,050,624 ≈ 1 MP
        '4:3': [1184, 888],    // 1184*888 = 1,051,392 ≈ 1 MP
        '3:4': [888, 1184]     // 888*1184 = 1,051,392 ≈ 1 MP
    };
    /** 圖樣提取點數（與後端一致）：依總解析度進位 MP，基數與每多 1 MP 來自點數規則 */
    function patternExtractPointsFromResolution(w, h) {
        var base = designPagePointsHints.patternExtract;
        var extra = designPagePointsHints.patternExtractPerExtra;
        if (base == null || extra == null) return null;
        var oneMp = 1024 * 1024;
        var totalPixels = w * h;
        var mp = Math.min(4, Math.ceil(totalPixels / oneMp) || 1);
        return base + (mp - 1) * extra;
    }
    function patternExtractPointsTooltipText() {
        var base = designPagePointsHints.patternExtract;
        var extra = designPagePointsHints.patternExtractPerExtra;
        if (base == null || extra == null) return '';
        return tf('customProduct.patternExtractPointsTooltip', '依總解析度（寬×高）計價：1 MP＝{base} 點，每多 1 MP ＋{extra} 點（無條件進位，上限 4 MP）', {
            base: String(base),
            extra: String(extra)
        });
    }
    function clampResolution(v) {
        var n = parseInt(v, 10);
        if (isNaN(n)) return 1024;
        var step = 8;
        var rounded = Math.round(n / step) * step;
        return Math.min(2048, Math.max(512, rounded));
    }
    function initPatternExtractPointsPopover() {
        var el = document.getElementById('patternExtractPointsHelp');
        if (!el || typeof bootstrap === 'undefined' || !bootstrap.Popover) return;
        var title = tr('customProduct.patternExtractPointsHelpLabel', '點數計價說明');
        var content = patternExtractPointsTooltipText();
        if (!content) return;
        var existing = bootstrap.Popover.getInstance(el);
        if (existing) existing.dispose();
        new bootstrap.Popover(el, {
            title: title,
            content: content,
            trigger: 'click',
            placement: 'top',
            container: 'body'
        });
    }
    function updatePatternExtractResolutionDisplay() {
        var mode = $('#patternExtractSizeMode').val();
        var hasImage = !!window.patternExtractImageDataUrl;
        if (mode === 'same' && !hasImage) {
            $('#patternExtractResolutionDisplay').text('—').attr('title', tr('customProduct.patternExtractResolutionHint', '選圖後顯示解析度'));
            var basePts = designPagePointsHints.patternExtract;
            if (basePts == null) {
                $('#patternExtractPointsDisplay').text('…').attr('title', '');
            } else {
                var fromLabel = tf('customProduct.patternExtractPointsFrom', '{n} 點起，依匯出解析度而定', { n: String(basePts) });
                var ptsLabel = (tr('customProduct.patternExtractPointsAbout', '約 {n} 點')).replace('{n}', String(basePts));
                $('#patternExtractPointsDisplay').text(fromLabel + ' · ' + ptsLabel).attr('title', fromLabel);
            }
            initPatternExtractPointsPopover();
            return;
        }
        var dims = getPatternExtractWidthHeight();
        $('#patternExtractResolutionDisplay').text(dims.w + '×' + dims.h).attr('title', tr('customProduct.currentResolution', '目前解析度'));
        var pts = patternExtractPointsFromResolution(dims.w, dims.h);
        var baseShown = designPagePointsHints.patternExtract;
        if (pts == null || baseShown == null) {
            $('#patternExtractPointsDisplay').text('…').attr('title', '');
        } else {
            var fromLabel = tf('customProduct.patternExtractPointsFrom', '{n} 點起，依匯出解析度而定', { n: String(baseShown) });
            var ptsLabel = (tr('customProduct.patternExtractPointsAbout', '約 {n} 點')).replace('{n}', String(pts));
            $('#patternExtractPointsDisplay').text(fromLabel + ' · ' + ptsLabel).attr('title', patternExtractPointsTooltipText());
        }
        initPatternExtractPointsPopover();
    }
    function getPatternExtractWidthHeight() {
        var mode = $('#patternExtractSizeMode').val();
        if (mode === 'aspect') {
            var pair = PATTERN_EXTRACT_ASPECT_MAP[$('#patternExtractAspectRatio').val()] || [1024, 1024];
            return { w: pair[0], h: pair[1] };
        }
        if (mode === 'manual') {
            var w = clampResolution($('#patternExtractWidth').val());
            var h = clampResolution($('#patternExtractHeight').val());
            return { w: w, h: h };
        }
        return window.patternExtractImageDimensions || { w: 1024, h: 1024 };
    }
    function updatePatternExtractSizeModeUI() {
        var mode = $('#patternExtractSizeMode').val();
        $('#patternExtractSizeAspect').css('display', mode === 'aspect' ? 'block' : 'none');
        $('#patternExtractSizeManualPanel').css('display', mode === 'manual' ? 'block' : 'none');
        updatePatternExtractResolutionDisplay();
    }
    // 圖樣提取：僅能從數位資產選擇圖片，設定預覽與解析度
    function setPatternExtractPreview(imageUrl) {
        if (!imageUrl || !imageUrl.trim()) {
            window.patternExtractImageDataUrl = null;
            window.patternExtractImageDimensions = { w: 1024, h: 1024 };
            $('#patternExtractPreviewImg').addClass('d-none').attr('src', '');
            $('#patternExtractPreviewInner').removeClass('d-none');
            updatePatternExtractResolutionDisplay();
            return;
        }
        window.patternExtractImageDataUrl = imageUrl.trim();
        $('#patternExtractPreviewImg').attr('src', window.patternExtractImageDataUrl).removeClass('d-none');
        $('#patternExtractPreviewInner').addClass('d-none');
        var img = document.getElementById('patternExtractPreviewImg');
        if (img) {
            img.onload = function () {
                var nw = img.naturalWidth || 1024;
                var nh = img.naturalHeight || 1024;
                window.patternExtractImageDimensions = { w: clampResolution(nw), h: clampResolution(nh) };
                updatePatternExtractResolutionDisplay();
            };
            if (img.complete) img.onload();
        } else {
            updatePatternExtractResolutionDisplay();
        }
    }
    $('#patternExtractSizeMode').on('change', updatePatternExtractSizeModeUI);
    $('#patternExtractAspectRatio').on('change', updatePatternExtractResolutionDisplay);
    $('#patternExtractWidth').on('input', function () {
        var v = clampResolution(this.value);
        $('#patternExtractWidth').val(v);
        $('#patternExtractWidthSlider').val(v);
        updatePatternExtractResolutionDisplay();
    });
    $('#patternExtractWidthSlider').on('input', function () {
        var v = parseInt(this.value, 10);
        $('#patternExtractWidth').val(v);
        updatePatternExtractResolutionDisplay();
    });
    $('#patternExtractHeight').on('input', function () {
        var v = clampResolution(this.value);
        $('#patternExtractHeight').val(v);
        $('#patternExtractHeightSlider').val(v);
        updatePatternExtractResolutionDisplay();
    });
    $('#patternExtractHeightSlider').on('input', function () {
        var v = parseInt(this.value, 10);
        $('#patternExtractHeight').val(v);
        updatePatternExtractResolutionDisplay();
    });
    updatePatternExtractSizeModeUI();
    var patternExtractApplyInProgress = false;
    window.__patternExtractLastResultImage = null;
    function syncPatternExtractApplyBtnLabel() {
        var $btn = $('#patternExtractApplyBtn');
        if (!$btn.length) return;
        if (patternExtractApplyInProgress) {
            $btn.prop('disabled', true).html('<i class="fas fa-spinner fa-spin me-2"></i><span>' +
                escapeHtmlText(tr('customProduct.patternExtractLoading', '圖樣提取中…')) + '</span>');
            return;
        }
        if ($btn.prop('disabled')) return;
        $btn.html('<i class="fas fa-crop-alt me-2"></i><span data-i18n="customProduct.extractPattern">' +
            escapeHtmlText(tr('customProduct.extractPattern', '提取圖樣')) + '</span>');
    }
    function refreshPatternExtractResultPlaceholder() {
        if (patternExtractApplyInProgress) return;
        var $wrap = $('#patternExtractResultWrap');
        if (!$wrap.length || window.__patternExtractLastResultImage || $wrap.find('.text-danger, .text-warning').length) return;
        $wrap.html(
            '<p class="placeholder-hint mb-0 text-muted">' + escapeHtmlText(tr('customProduct.resultHere', '結果會顯示在這裡')) + '</p>' +
            '<p class="scene-sim-result-note text-muted small mt-2 mb-0">' +
            escapeHtmlText(tr('customProduct.patternExtractResultNote', '此圖不會存入數位資產，請自行下載保存。')) + '</p>'
        );
    }
    function refreshPatternExtractResultArea() {
        if (patternExtractApplyInProgress) {
            var note = escapeHtmlText(tr('customProduct.patternExtractResultNote', '此圖不會存入數位資產，請自行下載保存。'));
            $('#patternExtractResultWrap').html('<p class="text-muted small mb-0">' +
                escapeHtmlText(tr('customProduct.patternExtractLoading', '圖樣提取中…')) + '</p>' +
                '<p class="scene-sim-result-note text-muted small mt-2 mb-0">' + note + '</p>');
            return;
        }
        if (window.__patternExtractLastResultImage) {
            renderPatternExtractResult(window.__patternExtractLastResultImage);
            return;
        }
        refreshPatternExtractResultPlaceholder();
    }
    function renderPatternExtractResult(imageDataUrl) {
        if (!imageDataUrl) return;
        window.__patternExtractLastResultImage = imageDataUrl;
        var wrap = $('#patternExtractResultWrap');
        var note = '<p class="scene-sim-result-note text-muted small mt-2 mb-0">' + (tr('customProduct.patternExtractResultNote', '此圖不會存入數位資產，請自行下載保存。')) + '</p>';
        var $inner = $('<div class="scene-sim-result-inner"></div>');
        $inner.append($('<img>').attr('src', imageDataUrl).attr('alt', tr('customProduct.patternExtractTab', '圖樣提取結果')).addClass('img-fluid rounded js-preview-enlarge').css({ maxWidth: '100%', cursor: 'zoom-in' }).attr('title', tr('customProduct.clickToEnlarge', '點擊放大')));
        var $btn = $('<a href="#" class="btn btn-sm btn-outline-primary mt-2"><i class="fas fa-download me-1"></i>' + (tr('customProduct.downloadImage', '下載圖片')) + '</a>');
        $btn.on('click', function (e) {
            e.preventDefault();
            try {
                var dataUrl = (imageDataUrl || '');
                var mimeMatch = dataUrl.match(/^data:image\/(jpeg|jpg|png);base64,/i);
                var ext = (mimeMatch && mimeMatch[1]) ? (mimeMatch[1].toLowerCase() === 'png' ? 'png' : 'jpg') : 'jpg';
                var mime = ext === 'png' ? 'image/png' : 'image/jpeg';
                var base64 = dataUrl.split(',')[1];
                if (!base64) return;
                var bin = atob(base64);
                var arr = new Uint8Array(bin.length);
                for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
                var blob = new Blob([arr], { type: mime });
                var url = URL.createObjectURL(blob);
                var a = document.createElement('a');
                a.href = url;
                a.download = 'pattern-extract.' + ext;
                a.click();
                URL.revokeObjectURL(url);
            } catch (err) { console.warn(err); }
        });
        $inner.append($btn).append(note);
        wrap.html('').append($inner);
    }
    $('#patternExtractApplyBtn').on('click', function () {
        var imageUrl = window.patternExtractImageDataUrl || '';
        if (!imageUrl) {
            alert(tr('customProduct.patternExtractSelectRequired', '請從數位資產選擇一張圖片'));
            return;
        }
        var $btn = $('#patternExtractApplyBtn');
        var $wrap = $('#patternExtractResultWrap');
        var prompt = ($('#patternExtractPrompt').val() || '').trim();
        var seamless = $('#patternExtractSeamless').prop('checked');
        var dims = getPatternExtractWidthHeight();
        var outputFormat = ($('#patternExtractOutputFormat').val() === 'png') ? 'png' : 'jpeg';
        patternExtractApplyInProgress = true;
        window.__patternExtractLastResultImage = null;
        syncPatternExtractApplyBtnLabel();
        $wrap.html('<p class="text-muted small mb-0">' + escapeHtmlText(tr('customProduct.patternExtractLoading', '圖樣提取中…')) + '</p><p class="scene-sim-result-note text-muted small mt-2 mb-0">' + escapeHtmlText(tr('customProduct.patternExtractResultNote', '此圖不會存入數位資產，請自行下載保存。')) + '</p>');
        var headers = { 'Content-Type': 'application/json' };
        Promise.resolve().then(function () {
            if (typeof window.AuthService !== 'undefined' && typeof window.AuthService.getSession === 'function') {
                return window.AuthService.getSession();
            }
            return null;
        }).then(function (session) {
            if (session && session.access_token) headers['Authorization'] = 'Bearer ' + session.access_token;
            var payload = { image: imageUrl, prompt: prompt, seamless: seamless, width: dims.w, height: dims.h, output_format: outputFormat };
            var sendExtract = function (p) {
                return fetch('/api/pattern-extract', {
                    method: 'POST',
                    headers: headers,
                    body: JSON.stringify(p)
                });
            };
            var C = window.MatchdoImageBackupConfirm;
            var run = C && C.withAcceptBackup
                ? C.withAcceptBackup(payload, function (p) {
                    return sendExtract(p).then(function (r) {
                        return r.json().then(function (data) { return { ok: r.ok, status: r.status, data: data }; });
                    });
                })
                : sendExtract(payload).then(function (r) { return r.json().then(function (data) { return { ok: r.ok, status: r.status, data: data }; }); });
            return run;
        }).then(function (result) {
                patternExtractApplyInProgress = false;
                $btn.prop('disabled', false);
                syncPatternExtractApplyBtnLabel();
                var data = result.data;
                var noteHtml = '<p class="scene-sim-result-note text-muted small mt-2 mb-0">' + escapeHtmlText(tr('customProduct.patternExtractResultNote', '此圖不會存入數位資產，請自行下載保存。')) + '</p>';
                if (result.declined) {
                    $wrap.html('<p class="text-muted small mb-0">' + escapeHtmlText((data && data.error) || tr('customProduct.patternExtractDeclined', '已取消，可稍後再送出。')) + '</p>' + noteHtml);
                    return;
                }
                if (result.status === 401) {
                    $wrap.html('<p class="text-warning small mb-0">' + escapeHtmlText(tr('customProduct.loginToSelectAssets', '請先登入')) + '</p>' + noteHtml);
                    return;
                }
                if (result.status === 402) {
                    $wrap.html('<p class="text-danger small mb-0">' + escapeHtmlText(tf('customProduct.patternExtractInsufficientPoints', '點數不足（需要 {required} 點）', { required: data.required || 20 })) + '</p>' + noteHtml);
                    return;
                }
                if (data.success && data.imageData) {
                    renderPatternExtractResult(data.imageData);
                } else {
                    $wrap.html('<p class="text-danger small mb-0">' + escapeHtmlText(data.error || tr('customProduct.patternExtractFail', '圖樣提取失敗')) + '</p>' + noteHtml);
                }
            })
            .catch(function (err) {
                patternExtractApplyInProgress = false;
                $btn.prop('disabled', false);
                syncPatternExtractApplyBtnLabel();
                $wrap.html('<p class="text-danger small mb-0">' + escapeHtmlText(tr('customProduct.patternExtractFail', '圖樣提取失敗')) + '</p><p class="scene-sim-result-note text-muted small mt-2 mb-0">' + escapeHtmlText(tr('customProduct.patternExtractResultNote', '此圖不會存入數位資產，請自行下載保存。')) + '</p>');
                console.warn('pattern-extract:', err);
            });
    });

    // —— 寫實化（獨立 Tab；點數與後台 payment_config 同步；不併入主生圖）——
    window.designToPhysicalImageDataUrl = null;
    var designToPhysicalApplyInProgress = false;
    function syncDesignToPhysicalApplyBtnLabel() {
        var $btn = $('#designToPhysicalApplyBtn');
        if (!$btn.length) return;
        if (designToPhysicalApplyInProgress) {
            $btn.prop('disabled', true).html('<i class="fas fa-spinner fa-spin me-2"></i><span>' +
                escapeHtmlText(tr('customProduct.designToPhysicalLoading', '寫實化中…')) + '</span>');
            return;
        }
        if ($btn.prop('disabled')) return;
        $btn.html('<i class="fas fa-cube me-2"></i><span data-i18n="customProduct.designToPhysicalApply">' +
            escapeHtmlText(tr('customProduct.designToPhysicalApply', '寫實化')) + '</span>');
    }
    function refreshDesignToPhysicalResultPlaceholder() {
        if (designToPhysicalApplyInProgress) return;
        var $wrap = $('#designToPhysicalResultWrap');
        if (!$wrap.length || $wrap.find('img').length || $wrap.find('.text-danger, .text-warning').length) return;
        $wrap.html('<p class="placeholder-hint mb-0 text-muted">' + escapeHtmlText(tr('customProduct.resultHere', '結果會顯示在這裡')) + '</p>');
    }
    function clearDesignToPhysicalPreview() {
        window.designToPhysicalImageDataUrl = null;
        $('#designToPhysicalPreviewImg').addClass('d-none').attr('src', '');
        $('#designToPhysicalPreviewInner').removeClass('d-none');
        $('#designToPhysicalClearBtn').addClass('d-none');
    }
    function setDesignToPhysicalPreview(imageUrl) {
        if (!imageUrl || !String(imageUrl).trim()) {
            clearDesignToPhysicalPreview();
            return;
        }
        window.designToPhysicalImageDataUrl = String(imageUrl).trim();
        $('#designToPhysicalPreviewImg').attr('src', window.designToPhysicalImageDataUrl).removeClass('d-none');
        $('#designToPhysicalPreviewInner').addClass('d-none');
        $('#designToPhysicalClearBtn').removeClass('d-none');
    }
    window.__designToPhysicalLastResultImage = null;
    function renderDesignToPhysicalResult(imageDataUrl, aiPrompt) {
        if (!imageDataUrl) return;
        window.__designToPhysicalLastResultImage = imageDataUrl;
        var wrap = $('#designToPhysicalResultWrap');
        var $inner = $('<div class="scene-sim-result-inner"></div>');
        $inner.append($('<img>').attr('src', imageDataUrl).attr('alt', tr('customProduct.designToPhysicalTab', '寫實化'))
            .addClass('img-fluid rounded js-preview-enlarge').css({ maxWidth: '100%', cursor: 'zoom-in' }).attr('title', tr('customProduct.clickToEnlarge', '點擊放大')));
        var $btnRow = $('<div class="d-flex flex-wrap gap-2 mt-2"></div>');
        var $btn = $('<a href="#" class="btn btn-sm btn-outline-primary"><i class="fas fa-download me-1"></i>' + (tr('customProduct.downloadImage', '下載圖片')) + '</a>');
        $btn.on('click', function (e) {
            e.preventDefault();
            try {
                var dataUrl = (imageDataUrl || '');
                var mimeMatch = dataUrl.match(/^data:image\/(jpeg|jpg|png);base64,/i);
                var ext = (mimeMatch && mimeMatch[1]) ? (mimeMatch[1].toLowerCase() === 'png' ? 'png' : 'jpg') : 'jpg';
                var mime = ext === 'png' ? 'image/png' : 'image/jpeg';
                var base64 = dataUrl.split(',')[1];
                if (!base64) return;
                var bin = atob(base64);
                var arr = new Uint8Array(bin.length);
                for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
                var blob = new Blob([arr], { type: mime });
                var url = URL.createObjectURL(blob);
                var a = document.createElement('a');
                a.href = url;
                a.download = 'photorealize.' + ext;
                a.click();
                URL.revokeObjectURL(url);
            } catch (err) { console.warn(err); }
        });
        var $addRef = $('<button type="button" class="btn btn-sm btn-outline-success"><i class="fas fa-plus me-1"></i>' +
            (tr('customProduct.designToPhysicalAddAsPrototype', '加入數位原型參考')) + '</button>');
        $addRef.on('click', function () {
            try {
                if (typeof addRefImageToSlot === 'function') {
                    var ok = addRefImageToSlot('prototype', imageDataUrl, { asset_kind: 'prototype', from: 'design_to_physical' });
                    if (ok) {
                        alert(tr('customProduct.designToPhysicalAddedRef', '已加入數位原型參考'));
                        var tabEl = document.getElementById('tab-product-design');
                        if (tabEl && typeof showBootstrapTab === 'function') showBootstrapTab(tabEl);
                    } else {
                        alert(refSlotsFullMessage());
                    }
                }
            } catch (err) { console.warn(err); }
        });
        $btnRow.append($btn).append($addRef);
        $inner.append($btnRow);
        wrap.html('').append($inner);
    }
    $('#designToPhysicalPickLocalBtn').on('click', function () {
        $('#designToPhysicalFileInput').trigger('click');
    });
    $('#designToPhysicalPreviewWrap').on('click', function (e) {
        if ($(e.target).closest('.scene-sim-preview-img').length) return;
        $('#designToPhysicalFileInput').trigger('click');
    });
    $('#designToPhysicalFileInput').on('change', function () {
        var f = this.files && this.files[0];
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function () { setDesignToPhysicalPreview(reader.result); };
        reader.readAsDataURL(f);
        this.value = '';
    });
    $('#designToPhysicalPreviewWrap').on('dragover', function (e) { e.preventDefault(); e.stopPropagation(); $(this).css('border-color', '#7A8FA3'); });
    $('#designToPhysicalPreviewWrap').on('dragleave', function (e) { e.preventDefault(); $(this).css('border-color', ''); });
    $('#designToPhysicalPreviewWrap').on('drop', function (e) {
        e.preventDefault();
        e.stopPropagation();
        $(this).css('border-color', '');
        var file = e.originalEvent && e.originalEvent.dataTransfer && e.originalEvent.dataTransfer.files && e.originalEvent.dataTransfer.files[0];
        if (!file || !file.type.match(/^image\//)) return;
        var reader = new FileReader();
        reader.onload = function (ev) { setDesignToPhysicalPreview(ev.target.result); };
        reader.readAsDataURL(file);
    });
    $('#designToPhysicalPickAssetBtn').on('click', function () {
        openAssetPickerModal('designToPhysical');
    });
    $('#designToPhysicalClearBtn').on('click', function () {
        clearDesignToPhysicalPreview();
    });
    $('#designToPhysicalApplyBtn').on('click', function () {
        var imageUrl = window.designToPhysicalImageDataUrl || '';
        if (!imageUrl) {
            alert(tr('customProduct.designToPhysicalSelectRequired', '請先選擇一張產品圖稿或示意圖'));
            return;
        }
        var $btn = $('#designToPhysicalApplyBtn');
        var $wrap = $('#designToPhysicalResultWrap');
        var prompt = ($('#designToPhysicalPrompt').val() || '').trim();
        designToPhysicalApplyInProgress = true;
        window.__designToPhysicalLastResultImage = null;
        $btn.prop('disabled', true).html('<i class="fas fa-spinner fa-spin me-2"></i><span>' +
            escapeHtmlText(tr('customProduct.designToPhysicalLoading', '寫實化中…')) + '</span>');
        $wrap.html('<p class="text-muted small mb-0">' + escapeHtmlText(tr('customProduct.designToPhysicalLoading', '寫實化中…')) + '</p>');
        var headers = { 'Content-Type': 'application/json' };
        Promise.resolve().then(function () {
            if (typeof window.AuthService !== 'undefined' && typeof window.AuthService.getSession === 'function') {
                return window.AuthService.getSession();
            }
            return null;
        }).then(function (session) {
            if (session && session.access_token) headers['Authorization'] = 'Bearer ' + session.access_token;
            return fetch('/api/design-to-physical', {
                method: 'POST',
                headers: headers,
                body: JSON.stringify({
                    image: imageUrl,
                    prompt: prompt,
                    category_key: ($('#imageCategoryMainSelect').val() || '').trim() || undefined,
                    subcategory_key: ($('#imageCategorySubSelect').val() || '').trim() || undefined
                })
            });
        }).then(function (r) { return r.json().then(function (data) { return { ok: r.ok, status: r.status, data: data }; }); })
            .then(function (result) {
                designToPhysicalApplyInProgress = false;
                $btn.prop('disabled', false);
                syncDesignToPhysicalApplyBtnLabel();
                var data = result.data;
                if (result.status === 401) {
                    $wrap.html('<p class="text-warning small mb-0">' + escapeHtmlText(tr('customProduct.loginToSelectAssets', '請先登入')) + '</p>');
                    return;
                }
                if (result.status === 402) {
                    $wrap.html('<p class="text-danger small mb-0">' + escapeHtmlText(tr('baseModels.insufficientPoints', '點數不足')) + '</p>');
                    return;
                }
                if (data.success && data.imageData) {
                    renderDesignToPhysicalResult(data.imageData, data.ai_prompt);
                } else {
                    $wrap.html('<p class="text-danger small mb-0">' + escapeHtmlText(data.error || tr('baseModels.designToPhysicalFail', '寫實化失敗')) + '</p>');
                }
            })
            .catch(function (err) {
                designToPhysicalApplyInProgress = false;
                $btn.prop('disabled', false);
                syncDesignToPhysicalApplyBtnLabel();
                $wrap.html('<p class="text-danger small mb-0">' + escapeHtmlText(tr('baseModels.designToPhysicalFail', '寫實化失敗')) + '</p>');
                console.warn('design-to-physical:', err);
            });
    });

    // —— 情境圖（獨立 Tab；可多圖參考，最多 8 張）——
    window.promoImageImageUrls = [];
    window.promoImageSourceType = 'digital_asset';
    window.promoImageSourceProductId = null;
    var promoImageOptionsLoaded = false;
    var promoImageOptionsData = null;
    var PROMO_IMAGE_MAX_REFS = 8;

    function clearPromoImagePreview() {
        window.promoImageImageUrls = [];
        window.promoImageSourceType = 'digital_asset';
        window.promoImageSourceProductId = null;
        renderPromoImageSelectedThumbs();
    }
    function renderPromoImageSelectedThumbs() {
        var $wrap = $('#promoImageSelectedThumbs');
        var $hint = $('#promoImageSelectedHint');
        var $clear = $('#promoImageClearBtn');
        $wrap.empty();
        var urls = window.promoImageImageUrls || [];
        urls.forEach(function (url, idx) {
            var $chip = $('<div class="promo-thumb-chip' + (idx === 0 ? ' is-primary' : '') + '"></div>');
            var $img = $('<img>').attr('src', url).attr('alt', tf('customProduct.promoImageRefThumbAlt', '參考 {n}', { n: idx + 1 }));
            var $rm = $('<button type="button" class="promo-thumb-remove">×</button>')
                .attr('title', tr('customProduct.promoImageRefThumbRemove', '移除'))
                .attr('aria-label', tr('customProduct.promoImageRefThumbRemove', '移除'));
            $rm.on('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                window.promoImageImageUrls = (window.promoImageImageUrls || []).filter(function (u) { return u !== url; });
                renderPromoImageSelectedThumbs();
            });
            $chip.append($img).append($rm);
            $wrap.append($chip);
        });
        if (urls.length) {
            $hint.text(tf('customProduct.promoImageSelectedCount', '已選 {count} 張（最多 {max}；第一張為主體，可再加入）', {
                count: urls.length,
                max: PROMO_IMAGE_MAX_REFS
            }));
            $clear.removeClass('d-none');
        } else {
            $hint.text(tr('customProduct.promoImageNoSelectionAdd', '尚未選圖 — 可多次從數位資產加入'));
            $clear.addClass('d-none');
        }
    }
    function setPromoImagePreview(imageUrl, sourceType, productId) {
        if (!imageUrl || !String(imageUrl).trim()) return;
        var url = String(imageUrl).trim();
        window.promoImageImageUrls = window.promoImageImageUrls || [];
        if (window.promoImageImageUrls.length === 0) {
            window.promoImageSourceType = sourceType || 'digital_asset';
            window.promoImageSourceProductId = productId ? String(productId).trim() : null;
        }
        if (window.promoImageImageUrls.indexOf(url) >= 0) {
            renderPromoImageSelectedThumbs();
            return;
        }
        if (window.promoImageImageUrls.length >= PROMO_IMAGE_MAX_REFS) {
            alert(tf('customProduct.promoImageMaxRefs', '最多選 {max} 張參考圖', { max: PROMO_IMAGE_MAX_REFS }));
            return;
        }
        window.promoImageImageUrls.push(url);
        renderPromoImageSelectedThumbs();
    }
    window.setPromoImagePreview = setPromoImagePreview;
    window.renderPromoImageSelectedThumbs = renderPromoImageSelectedThumbs;
    function getPromoImageDims() {
        var ratio = ($('#promoImageRatioSelect').val() || '1:1');
        var mp = parseInt($('#promoImageMpSelect').val(), 10) || 1;
        if (window.MatchdoPromoImage && typeof window.MatchdoPromoImage.dimsForRatio === 'function') {
            return window.MatchdoPromoImage.dimsForRatio(ratio, mp);
        }
        return { w: 1024, h: 1024, ratio: '1:1', mp: 1 };
    }
    function refreshPromoImagePointsDisplay() {
        var dims = getPromoImageDims();
        var hint = dims.w + '×' + dims.h;
        if (dims.mp && dims.mp < (parseInt($('#promoImageMpSelect').val(), 10) || 1)) {
            hint += tf('customProduct.promoImageMpCapHint', '（此比例最高約 {mp} MP）', { mp: dims.mp });
        }
        $('#promoImageDimsHint').text(hint);
        var fallback = '…';
        if (window.MatchdoPromoImage && typeof window.MatchdoPromoImage.formatPromoTabPricingHint === 'function' && promoImageOptionsData) {
            var formattedPromoPts = window.MatchdoPromoImage.formatPromoTabPricingHint(promoImageOptionsData);
            if (formattedPromoPts) fallback = formattedPromoPts;
        }
        $('#promoImagePointsDisplay').text(fallback);
        if (window.MatchdoPromoImage && typeof window.MatchdoPromoImage.pointsPreview === 'function') {
            window.MatchdoPromoImage.pointsPreview().then(function (res) {
                if (res && res.ok && res.data && res.data.points != null) {
                    var note = res.data.is_subscriber_pricing ? (tr('customProduct.promoImagePointsSubscriber', '（訂閱價）')) : '';
                    $('#promoImagePointsDisplay').text(tf('customProduct.promoImagePointsPerRun', '每張 {points} 點', { points: res.data.points }) + note);
                }
            }).catch(function () {});
        }
    }
    window.refreshPromoImagePointsDisplay = refreshPromoImagePointsDisplay;
    function ensurePromoImageOptions(forceReload) {
        if (promoImageOptionsLoaded && !forceReload) return Promise.resolve();
        if (!window.MatchdoPromoImage || typeof window.MatchdoPromoImage.loadOptions !== 'function') {
            return Promise.resolve();
        }
        var promoLang = (window.i18n && typeof window.i18n.getLang === 'function') ? window.i18n.getLang() : '';
        return window.MatchdoPromoImage.loadOptions(promoLang, !!forceReload).then(function (res) {
            var data = (res && res.data) || {};
            promoImageOptionsData = data;
            var pricingHintEl = document.getElementById('promoImagePricingHint');
            if (pricingHintEl && window.MatchdoPromoImage && typeof window.MatchdoPromoImage.formatPromoTabPricingHint === 'function') {
                pricingHintEl.textContent = (tr('customProduct.promoImageIntroPrefix', '把產品圖做成可當 DM、廣告、宣傳用的主視覺。')) +
                    window.MatchdoPromoImage.formatPromoTabPricingHint(data) + '；' +
                    (tr('customProduct.promoImageIntroSuffix', '可多選參考圖（最多 8 張）。'));
            }
            var themes = data.themes || data.templates || [];
            var scenes = data.scenes || [];
            window.MatchdoPromoImage.fillSelect(
                document.getElementById('promoImageThemeSelect'),
                themes,
                'key',
                'name',
                ''
            );
            window.MatchdoPromoImage.fillSelect(
                document.getElementById('promoImageEnvSelect'),
                scenes,
                'key',
                'name',
                tr('customProduct.promoImageSceneNone', '（不指定場景）')
            );
            if (typeof window.MatchdoPromoImage.fillPhotographySelect === 'function') {
                window.MatchdoPromoImage.fillPhotographySelect(
                    document.getElementById('promoImagePhotoSelect'),
                    data.photography_sets || [],
                    tr('customProduct.promoImagePhotoNone', '（不追加）')
                );
            } else {
                window.MatchdoPromoImage.fillSelect(
                    document.getElementById('promoImagePhotoSelect'),
                    data.photography_sets || [],
                    'id',
                    'name',
                    tr('customProduct.promoImagePhotoNone', '（不追加）')
                );
            }
            if (typeof window.MatchdoPromoImage.bindSelectHint === 'function') {
                window.MatchdoPromoImage.bindSelectHint(
                    document.getElementById('promoImageThemeSelect'),
                    document.getElementById('promoImageThemeHint'),
                    themes,
                    'key'
                );
                window.MatchdoPromoImage.bindSelectHint(
                    document.getElementById('promoImageEnvSelect'),
                    document.getElementById('promoImageEnvHint'),
                    scenes,
                    'key'
                );
            }
            promoImageOptionsLoaded = true;
            if (data.slot_migration_hint) {
                $('#promoImageThemeHint').text(data.slot_migration_hint);
            } else if (data.migration_hint) {
                $('#promoImageThemeHint').text(data.migration_hint);
            }
            if (!scenes.length && !data.slot_migration_hint) {
                $('#promoImageEnvHint').text(tr('customProduct.promoImageEnvAdminHint', '尚無場景選項：請至後台「情境圖主題／場景」→ 場景分頁新增，或執行 docs/add-promo-theme-scene-slots.sql'));
            }
            refreshPromoImagePointsDisplay();
        }).catch(function (err) {
            console.warn('promo-image options:', err);
        });
    }
    function renderPromoImageResult(imageDataUrl, meta) {
        if (!imageDataUrl && !(meta && meta.image_url)) return;
        var wrap = document.getElementById('promoImageResultWrap');
        if (!wrap || !window.MatchdoPromoImage || typeof window.MatchdoPromoImage.renderPromoResultPanel !== 'function') return;
        var noteHtml = '<p class="scene-sim-result-note text-muted small mt-2 mb-0">' +
            (tr('customProduct.promoImageResultNote', '生成後可下載，並儲存至「我的數位資產 → 情境圖」。')) + '</p>';
        window.MatchdoPromoImage.renderPromoResultPanel(wrap, imageDataUrl, meta, {
            resultNoteHtml: noteHtml,
            actions: {
                labels: {
                    download: tr('customProduct.downloadImage', '下載圖片'),
                    save: tr('customProduct.promoSaveToLibrary', '儲存到數位資產庫'),
                    saved: tr('customProduct.promoSavedToLibrary', '已存入數位資產庫'),
                    viewLibrary: tr('customProduct.promoViewLibrary', '查看資產庫')
                }
            }
        });
    }

    $('#tab-promo-image').on('shown.bs.tab', function () {
        ensurePromoImageOptions(true);
    });
    $('#tab-promo-camera').on('shown.bs.tab', function () {
        ensurePromoCameraEmbedLoaded();
    });
    $('#promoImageRatioSelect').on('change', refreshPromoImagePointsDisplay);
    $('#promoImageMpSelect').on('change', refreshPromoImagePointsDisplay);
    $('#promoImagePickAssetBtn').on('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        openAssetPickerModal('promoImage');
    });
    $('#promoImageClearBtn').on('click', function () {
        clearPromoImagePreview();
    });
    $('#promoImageApplyBtn').on('click', function () {
        var urls = (window.promoImageImageUrls || []).slice();
        if (!urls.length) {
            alert(tr('customProduct.promoImageSelectRequired', '請先從數位資產加入至少一張圖片'));
            return;
        }
        var $btn = $('#promoImageApplyBtn');
        var $wrap = $('#promoImageResultWrap');
        var noteHtml = '<p class="scene-sim-result-note text-muted small mt-2 mb-0">' +
            (tr('customProduct.promoImageResultNote', '生成後可下載，並儲存至「我的數位資產 → 情境圖」。')) + '</p>';
        var dims = getPromoImageDims();
        var payload = {
            images: urls,
            image: urls[0],
            width: dims.w,
            height: dims.h,
            aspect_ratio: dims.ratio || ($('#promoImageRatioSelect').val() || '1:1'),
            theme_key: ($('#promoImageThemeSelect').val() || '').trim(),
            scene_template_key: ($('#promoImageThemeSelect').val() || '').trim(),
            scene_key: ($('#promoImageEnvSelect').val() || '').trim(),
            user_prompt: ($('#promoImagePrompt').val() || '').trim(),
            photography_set_id: ($('#promoImagePhotoSelect').val() || '').trim() || undefined,
            source_type: window.promoImageSourceProductId ? 'custom_product' : (window.promoImageSourceType || 'digital_asset'),
            source_id: window.promoImageSourceProductId || undefined,
            show_on_homepage: (window.MatchdoShowOnHomepageControl
                ? window.MatchdoShowOnHomepageControl.readChecked('promoImageShowOnHomepage')
                : true)
        };
        $btn.prop('disabled', true);
        $wrap.html('<p class="text-muted small mb-0">' + (tr('customProduct.promoImageLoading', '情境建立中…')) + '</p>' + noteHtml);
        var genFn = (window.MatchdoPromoImage && window.MatchdoPromoImage.generate)
            ? window.MatchdoPromoImage.generate
            : null;
        if (!genFn) {
            $btn.prop('disabled', false);
            $wrap.html('<p class="text-danger small mb-0">' + (tr('customProduct.promoImageModuleMissing', '情境圖模組未載入')) + '</p>' + noteHtml);
            return;
        }
        genFn(payload).then(function (result) {
            $btn.prop('disabled', false);
            var data = result.data || {};
            if (result.status === 401) {
                $wrap.html('<p class="text-warning small mb-0">' + (tr('customProduct.loginToSelectAssets', '請先登入')) + '</p>' + noteHtml);
                return;
            }
            if (result.status === 402) {
                $wrap.html('<p class="text-danger small mb-0">' + (data.error || tf('customProduct.promoImageInsufficientPoints', '點數不足（需要 {n} 點）', { n: (data.required || 20) })) + '</p>' + noteHtml);
                return;
            }
            if (data.success && (data.imageData || data.image_url)) {
                var promoMeta = {
                    id: data.id,
                    image_url: data.image_url,
                    width: data.width,
                    height: data.height,
                    aspect_ratio: payload.aspect_ratio,
                    points_deducted: data.points_deducted
                };
                renderPromoImageResult(data.imageData, promoMeta);
            } else {
                $wrap.html('<p class="text-danger small mb-0">' + (data.error || tr('customProduct.loadFailed', '載入失敗')) + '</p>' + noteHtml);
            }
        }).catch(function (err) {
            $btn.prop('disabled', false);
            $wrap.html('<p class="text-danger small mb-0">' + tr('customProduct.loadFailed', '載入失敗') + '</p>' + noteHtml);
            console.warn('promo-image:', err);
        });
    });

    function applyCustomProductJsonLd() {
        var wp = document.getElementById('custom-product-ld-webpage');
        var bc = document.getElementById('custom-product-ld-breadcrumb');
        if (!wp && !bc) return;
        var pageName = tr('customProduct.ogTitle', '產品設計 - MATCHDO 合做');
        var pageDesc = tr('customProduct.metaDescription', '設計客製產品，上傳參考圖或文字描述，選擇材質與尺寸，直接媒合廠商生產。');
        var siteName = tr('customProduct.ogSiteName', 'MATCHDO 合做');
        if (wp) {
            wp.textContent = JSON.stringify({
                '@context': 'https://schema.org',
                '@type': 'WebPage',
                name: pageName,
                url: 'https://matchdo.cc/custom-product.html',
                description: pageDesc,
                isPartOf: { '@type': 'WebSite', name: siteName, url: 'https://matchdo.cc' }
            });
        }
        if (bc) {
            bc.textContent = JSON.stringify({
                '@context': 'https://schema.org',
                '@type': 'BreadcrumbList',
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: tr('nav.home', '首頁'), item: 'https://matchdo.cc/' },
                    { '@type': 'ListItem', position: 2, name: tr('customProduct.breadcrumbCustomHub', '客製產品'), item: 'https://matchdo.cc/custom/' },
                    { '@type': 'ListItem', position: 3, name: tr('customProduct.pageTitle', '產品設計'), item: 'https://matchdo.cc/custom-product.html' }
                ]
            });
        }
    }

    function customProductOnLocaleReady() {
        applyCustomProductJsonLd();
        if (typeof window.syncCatSheetChromeI18n === 'function') window.syncCatSheetChromeI18n();
        if (typeof window.updateCategoryMobileBtnLabels === 'function') window.updateCategoryMobileBtnLabels();
        var $tabs = $('#pastGalleryTabs');
        if ($tabs.length) {
            $tabs.attr('aria-label', tr('customProduct.pastGalleryTabsAria', '數位資產分類'));
        }
        if (typeof syncPastGalleryTabLabels === 'function') syncPastGalleryTabLabels();
        if (typeof syncDesignTabActiveUi === 'function') syncDesignTabActiveUi(getTabParamFromPathname());
        if (typeof refreshMaterialComboRefAddonsOnLocale === 'function') refreshMaterialComboRefAddonsOnLocale();
        if (typeof window.__renderIntentSlots === 'function') window.__renderIntentSlots();
        if (typeof refreshVendorPickerChromeI18n === 'function') refreshVendorPickerChromeI18n();
        if (typeof refreshVendorStylesBrowseI18n === 'function') refreshVendorStylesBrowseI18n();
        if (typeof refreshGeneratedPreviewOnLocale === 'function') refreshGeneratedPreviewOnLocale();
        if (typeof refreshPastGalleryChromeOnLocale === 'function') refreshPastGalleryChromeOnLocale();
        if (typeof refreshPastItemModalOnLocale === 'function') refreshPastItemModalOnLocale();
        if (typeof syncGenerateImageButtonLabel === 'function') syncGenerateImageButtonLabel();
        if (typeof updateGeneratePointsDisplay === 'function') updateGeneratePointsDisplay();
        if (typeof updateDesignToPhysicalPointsDisplay === 'function') updateDesignToPhysicalPointsDisplay();
        if (typeof syncDesignToPhysicalApplyBtnLabel === 'function') syncDesignToPhysicalApplyBtnLabel();
        if (designToPhysicalApplyInProgress) {
            $('#designToPhysicalResultWrap').html('<p class="text-muted small mb-0">' +
                escapeHtmlText(tr('customProduct.designToPhysicalLoading', '寫實化中…')) + '</p>');
        } else if (window.__designToPhysicalLastResultImage && typeof renderDesignToPhysicalResult === 'function') {
            renderDesignToPhysicalResult(window.__designToPhysicalLastResultImage, null);
        } else if (typeof refreshDesignToPhysicalResultPlaceholder === 'function') {
            refreshDesignToPhysicalResultPlaceholder();
        }
        if (typeof syncSceneSimApplyBtnLabel === 'function') syncSceneSimApplyBtnLabel();
        if (typeof refreshSceneSimResultArea === 'function') refreshSceneSimResultArea();
        if (typeof updateSceneSimPointsDisplay === 'function') updateSceneSimPointsDisplay();
        if (typeof syncPatternExtractApplyBtnLabel === 'function') syncPatternExtractApplyBtnLabel();
        if (typeof refreshPatternExtractResultArea === 'function') refreshPatternExtractResultArea();
        if (typeof updatePatternExtractResolutionDisplay === 'function') updatePatternExtractResolutionDisplay();
        if (typeof window.renderPromoImageSelectedThumbs === 'function') window.renderPromoImageSelectedThumbs();
        if (typeof window.refreshPromoImagePointsDisplay === 'function') window.refreshPromoImagePointsDisplay();
        if ($('#tab-promo-image').hasClass('active') && typeof ensurePromoImageOptions === 'function') {
            ensurePromoImageOptions(true);
        }
        var $promoBtn = $('#promoImageApplyBtn');
        if ($promoBtn.length && !$promoBtn.prop('disabled')) {
            var $promoLbl = $promoBtn.find('span[data-i18n]');
            if ($promoLbl.length) $promoLbl.text(tr('customProduct.promoImageGenerateBtn', '生成情境圖'));
        }
        if (window.CustomProductSpecSummary && typeof window.CustomProductSpecSummary.refresh === 'function') {
            window.CustomProductSpecSummary.refresh();
        }
    }
    window.customProductOnLocaleReady = customProductOnLocaleReady;
    if (window.i18n && window.i18n.ready) {
        window.i18n.ready.then(customProductOnLocaleReady).catch(function () {});
    }
});

// 聯繫廠商（全域函數）
function contactManufacturer(id) {
    // TODO: 實作聯繫功能
    var msgKey = 'customProduct.contactMfrDeveloping';
    var v = (window.i18n && window.i18n.t) ? window.i18n.t(msgKey) : '';
    var fb = '聯繫功能開發中，廠商 ID: {id}';
    var msg = (v && v !== msgKey) ? v : fb;
    alert(String(msg).replace('{id}', id));
}

// 重試生成圖片
function retryGeneration() {
    $('#generatedImagePreview').empty();
    $('#generateImageBtn').click();
}

// 切換到上傳模式
function switchToUpload() {
    $('#textInput').prop('checked', false);
    $('#imageUpload').prop('checked', true).trigger('change');
    $('#generatedImagePreview').empty();
}
