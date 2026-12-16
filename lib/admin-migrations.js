'use strict';

const fs = require('fs');
const path = require('path');

const DOCS_DIR = path.join(__dirname, '..', 'docs');

/** 白名單：僅允許執行此清單內的 migration（不可貼任意 SQL） */
const MIGRATIONS = [
    {
        id: 'digital-prototype-ai-tags',
        title: '廠商素材／作品集 AI 標籤欄位',
        description: 'vendor_assets、manufacturer_portfolio 新增 ai_tags、image_semantics_json 等（§6 T0-1）',
        files: ['add-digital-prototype-ai-tags.sql'],
        check: async (client) => columnExists(client, 'vendor_assets', 'ai_tags')
    },
    {
        id: 'custom-products-semantics',
        title: '訂製品語意欄位',
        description: 'custom_products 新增 prompt_semantics_json、image_semantics_json、ai_tags（§6 T0-2）',
        files: ['add-custom-products-semantics.sql'],
        check: async (client) => columnExists(client, 'custom_products', 'ai_tags')
    },
    {
        id: 'custom-products-semantics-taxonomy',
        title: '設計圖 AI 分維標籤',
        description: 'custom_products.ai_tags_by_dimension（風格、材質、顏色、結構、特色等）',
        files: ['add-custom-products-semantics-taxonomy.sql'],
        check: async (client) => columnExists(client, 'custom_products', 'ai_tags_by_dimension')
    },
    {
        id: 'custom-products-data-lineage',
        title: '訂製生圖資料血緣',
        description: 'is_vendor_self_serve 等（僅後端分析，不暴露前端）',
        files: ['add-custom-products-data-lineage.sql'],
        check: async (client) => columnExists(client, 'custom_products', 'is_vendor_self_serve')
    },
    {
        id: 'custom-products-designer-region',
        title: '設計者國家（IP 快照）',
        description: 'designer_country_code 等；僅 IP 推斷，不強制填寫',
        files: ['add-custom-products-designer-region.sql'],
        check: async (client) => columnExists(client, 'custom_products', 'designer_country_code')
    },
    {
        id: 'visual-semantics-events',
        title: '視覺語意事件表',
        description: '建立 visual_semantics_events 供搜尋與趨勢累積（§6 T0-3）',
        files: ['add-visual-semantics-events.sql'],
        check: async (client) => tableExists(client, 'visual_semantics_events')
    },
    {
        id: 'industry-supplier-catalog',
        title: '產業供應商目錄（B 線）',
        description: 'industry_suppliers、supplier_catalog_items、manufacturer_supplier_imports',
        files: ['add-industry-supplier-catalog.sql'],
        check: async (client) => tableExists(client, 'supplier_catalog_items')
    },
    {
        id: 'supplier-catalog-i18n-en',
        title: 'B 線供應商目錄英文欄',
        description: 'supplier_catalog_items.title_en／description_en、industry_suppliers.name_en（見 docs/add-supplier-catalog-i18n-en.sql）',
        files: ['add-supplier-catalog-i18n-en.sql'],
        check: async (client) => columnExists(client, 'supplier_catalog_items', 'title_en')
    },
    {
        id: 'vendor-capability-custom-labels-i18n-en',
        title: '自填工藝與聯絡 bio 英文欄',
        description: 'capability_custom_labels_en、contact_info.bio／bio_en（見 docs/add-vendor-capability-custom-labels-i18n-en.sql）',
        files: ['add-vendor-capability-custom-labels-i18n-en.sql'],
        check: async (client) => columnExists(client, 'vendor_assets', 'capability_custom_labels_en')
    },
    {
        id: 'manufacturer-logo',
        title: '廠商 logo_url 欄位',
        description: 'manufacturers.logo_url（廠商頁頭像；後台 PATCH 需要）',
        files: ['add-manufacturer-logo.sql'],
        check: async (client) => columnExists(client, 'manufacturers', 'logo_url')
    },
    {
        id: 'vendor-catalog-groups-asset-kind',
        title: '廠商自訂分類 asset_kind',
        description: 'vendor_catalog_groups.asset_kind（材料／零件獨立分類）',
        files: ['add-vendor-catalog-groups-asset-kind.sql'],
        check: async (client) => columnExists(client, 'vendor_catalog_groups', 'asset_kind')
    },
    {
        id: 'vendor-catalog-groups-slug-per-kind',
        title: '廠商自訂分類 slug 依類型唯一',
        description: '材料／零件與原型可同名；避免跨類型 slug 撞唯一索引導致新增 500',
        files: ['add-vendor-catalog-groups-slug-per-kind.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT EXISTS (
                    SELECT 1 FROM pg_indexes
                    WHERE schemaname = 'public' AND indexname = 'idx_vendor_catalog_groups_mfr_kind_slug'
                ) AS ok`
            );
            return !!r.rows[0]?.ok;
        }
    },
    {
        id: 'vendor-asset-kind',
        title: '數位版型 asset_kind（原型／材料）',
        description: 'vendor_assets 新增 asset_kind：prototype | material',
        files: ['add-vendor-asset-kind.sql'],
        check: async (client) => columnExists(client, 'vendor_assets', 'asset_kind')
    },
    {
        id: 'vendor-asset-guide-links-multi-pick',
        title: '看可搭配配件複選（主產品層級）',
        description: 'vendor_assets.guide_links_multi_pick（取代廠商逐筆擇一組設定）',
        files: ['add-vendor-asset-guide-links-multi-pick.sql'],
        check: async (client) => columnExists(client, 'vendor_assets', 'guide_links_multi_pick')
    },
    {
        id: 'manufacturer-taxonomy',
        title: '廠商分類三維度（MT-1）',
        description: 'taxonomy_nodes、vendor_asset／portfolio 工藝連結、production_type_key',
        files: ['add-manufacturer-taxonomy.sql'],
        check: async (client) => tableExists(client, 'taxonomy_nodes')
    },
    {
        id: 'visual-semantics-all',
        title: '視覺語意庫（一次執行三項）',
        description: '依序執行上述三個 migration；新環境建議用此項',
        files: [
            'add-digital-prototype-ai-tags.sql',
            'add-custom-products-semantics.sql',
            'add-visual-semantics-events.sql'
        ],
        check: async (client) => {
            const a = await columnExists(client, 'vendor_assets', 'ai_tags');
            const b = await columnExists(client, 'custom_products', 'ai_tags');
            const c = await tableExists(client, 'visual_semantics_events');
            return a && b && c;
        }
    },
    {
        id: 'promo-theme-scene-slots',
        title: '情境圖主題／場景 slot 欄位',
        description: 'promo_scene_templates.slot（theme|scene）＋預設場景種子；後台「場景」分頁才可編輯',
        files: ['add-promo-theme-scene-slots.sql', 'fix-promo-scene-slot-mismatch.sql'],
        check: async (client) => columnExists(client, 'promo_scene_templates', 'slot')
    },
    {
        id: 'promo-scene-multilang',
        title: '情境圖主題／場景多語系',
        description: 'promo_scene_templates.name_en 等',
        files: ['add-promo-scene-templates-multilang.sql'],
        check: async (client) => columnExists(client, 'promo_scene_templates', 'name_en')
    },
    {
        id: 'promo-show-on-homepage',
        title: '情境圖媒體牆公開欄位',
        description: 'product_promo_generations.show_on_homepage',
        files: ['add-promo-show-on-homepage.sql'],
        check: async (client) => columnExists(client, 'product_promo_generations', 'show_on_homepage')
    },
    {
        id: 'promo-vendor-asset-homepage-backfill',
        title: '情境圖 vendor_asset 補媒體牆（新圖上首頁）',
        description: '執行 backfill-promo-media-wall.sql：vendor_asset 且 show_on_homepage≠true 的成功情境圖改為公開',
        files: ['backfill-promo-media-wall.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT NOT EXISTS (
                    SELECT 1 FROM public.product_promo_generations
                    WHERE status = 'success'
                      AND result_image_url IS NOT NULL
                      AND source_type = 'vendor_asset'
                      AND source_id IS NOT NULL
                      AND show_on_homepage IS DISTINCT FROM true
                    LIMIT 1
                ) AS ok`
            );
            return !!(r.rows && r.rows[0] && r.rows[0].ok === true);
        }
    },
    {
        id: 'custom-products-title-i18n',
        title: '訂製品標題英文欄位',
        description: 'custom_products.title_en（Gemini 雙語標題）',
        files: ['add-custom-products-title-i18n.sql'],
        check: async (client) => columnExists(client, 'custom_products', 'title_en')
    },
    {
        id: 'repair-custom-products-clear-prompt-polluted-titles',
        title: '清設計稿 title 被提示詞污染（一次性）',
        description: 'semantics 未寫入前、title 與 generation_prompt 相同者清空 title',
        files: ['repair-custom-products-clear-prompt-polluted-titles.sql'],
        check: async () => true
    },
    {
        id: 'promo-generations-semantics',
        title: '情境圖 Gemini 語意欄位',
        description: 'product_promo_generations.ai_tags / description / image_semantics_json',
        files: ['add-promo-generations-semantics.sql'],
        check: async (client) => columnExists(client, 'product_promo_generations', 'ai_tags')
    },
    {
        id: 'material-color-palettes',
        title: '材料組合配色範例',
        description: 'material_color_palette_types + material_color_palettes（官方／我的雙色表）',
        files: ['add-material-color-palettes.sql'],
        check: async (client) => tableExists(client, 'material_color_palettes')
    },
    {
        id: 'material-color-palette-ratios',
        title: '材料組合配色比重欄位',
        description: 'material_color_palettes.ratio_preset / ratio_percents（雙色／三色）',
        files: ['add-material-color-palette-ratios.sql'],
        check: async (client) => columnExists(client, 'material_color_palettes', 'ratio_percents')
    },
    {
        id: 'material-color-palette-notes',
        title: '材料組合配色備註',
        description: 'material_color_palettes.note（備註描述選填）',
        files: ['add-material-color-palette-notes.sql'],
        check: async (client) => columnExists(client, 'material_color_palettes', 'note')
    },
    {
        id: 'material-color-palette-i18n',
        title: '材料組合配色多語系',
        description: '類型／配色 name_en 等＋note_en 等（後台維護，前台 ?lang= 顯示）',
        files: ['add-material-color-palette-i18n.sql'],
        check: async (client) => columnExists(client, 'material_color_palettes', 'name_en')
    },
    {
        id: 'photography-prompt-multilang',
        title: '攝影參數組多語系',
        description: 'photography_prompt_sets.name_en 等',
        files: ['add-photography-prompt-sets-multilang.sql'],
        check: async (client) => columnExists(client, 'photography_prompt_sets', 'name_en')
    },
    {
        id: 'design-direction-categories-seed',
        title: '設計風向分類種子（覆寫錯誤再製分類）',
        description: '停用舊再製分類，寫入 12 品類域＋子分類（與 seed-design-direction-categories.sql 相同）',
        files: ['seed-design-direction-categories.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT COUNT(*)::int AS n FROM public.remake_categories WHERE key = 'formal_wear' AND is_active = true`
            );
            return (r.rows[0] && r.rows[0].n > 0);
        }
    },
    {
        id: 'material-color-palette-examples-seed',
        title: '材料組合配色範例種子（雙色／三色，含英文）',
        description: '13 個風格類型＋77 組雙色＋84 組三色官方配色範例（依尼龍布寵物用品色卡整理，含英文；不含單色）',
        files: ['seed-material-color-palette-examples.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT COUNT(*)::int AS n FROM public.material_color_palettes
                 WHERE owner_scope = 'platform' AND color_count = 3`
            );
            return (r.rows[0] && r.rows[0].n >= 80);
        }
    },
    {
        id: 'material-color-palette-metal-wood-seed',
        title: '配色範例：金屬色／木質色',
        description: '新增「金屬色」「木質色」類型＋雙色／三色官方範例（含英文；可重複執行）',
        files: ['seed-material-color-palette-metal-wood.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT COUNT(*)::int AS n FROM public.material_color_palette_types
                 WHERE name IN ('金屬色', '木質色') AND is_active = true`
            );
            return (r.rows[0] && r.rows[0].n >= 2);
        }
    },
    {
        id: 'material-color-palette-en-backfill',
        title: '官方配色英文回填',
        description: '回填舊官方配色缺漏的 name_en／note_en（前台 ?lang=en 顯示）',
        files: ['backfill-material-color-palette-en.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT COUNT(*)::int AS n FROM public.material_color_palettes
                 WHERE owner_scope = 'platform'
                   AND (name_en IS NULL OR btrim(name_en) = '')
                   AND name ~ '[一-龥]'`
            );
            return (r.rows[0] && r.rows[0].n === 0);
        }
    },
    {
        id: 'user-material-presets',
        title: '材料組合常用文字（材質／分界處）',
        description: 'user_material_presets：帳號自存材質名與分界處文字，材料組合頁點選填入',
        files: ['add-user-material-presets.sql'],
        check: async (client) => columnExists(client, 'user_material_presets', 'kind')
    },
    {
        id: 'rename-custom-products-title-design-draft',
        title: '舊標題「產品設計圖」→「產品設計稿」',
        description: '一次性 UPDATE custom_products.title／title_en；不改表結構',
        files: ['rename-custom-products-title-design-draft.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT COUNT(*)::int AS n FROM public.custom_products WHERE title = '產品設計圖'`
            );
            return !((r.rows[0] && r.rows[0].n) > 0);
        }
    },
    {
        id: 'provenance-resume-fields',
        title: '生圖履歷欄位（扣點 FK、composed prompt、衍生鏈）',
        description: 'custom_products、product_promo_generations 新增 credit_transaction_id、composed_flux_prompt、generation_meta_json、parent_record_*',
        files: ['add-provenance-resume-fields.sql'],
        check: async (client) => columnExists(client, 'custom_products', 'composed_flux_prompt')
    },
    {
        id: 'promo-space-use-types',
        title: '空間攝影・空間用途字典',
        description: 'promo_space_use_types（Space use 下拉；name／name_en 等多語）',
        files: ['add-promo-space-use-types.sql'],
        check: async (client) => tableExists(client, 'promo_space_use_types')
    },
    {
        id: 'promo-scene-templates-name-en',
        title: '情境圖主題／場景英文名',
        description: 'promo_scene_templates.name_en 回填（不覆寫已填英文）',
        files: ['patch-promo-scene-templates-name-en.sql'],
        check: async (client) => {
            if (!(await tableExists(client, 'promo_scene_templates'))) return false;
            if (!(await columnExists(client, 'promo_scene_templates', 'name_en'))) return false;
            const r = await client.query(
                `SELECT NOT EXISTS (
                    SELECT 1 FROM public.promo_scene_templates
                    WHERE is_active = true
                      AND name IN (
                        '主視覺/Banner', '商品頁情境輔助圖', '社群貼文', '活動宣傳風',
                        '廣告投放素材', '品牌質感廣告', '型錄／電商廣告', '電子報/EDM行銷',
                        '品牌形象/關於我們頁面', '純商品規格展示（無情境）'
                      )
                      AND (name_en IS NULL OR btrim(name_en) = '')
                ) AS ok`
            );
            return !!(r.rows && r.rows[0] && r.rows[0].ok);
        }
    },
    {
        id: 'promo-portrait-mood-pipeline',
        title: '商攝人像・氛圍兩段順序',
        description: 'payment_config：promo_portrait_mood_pipeline（lite_then_flux／flux_then_lite）',
        files: ['add-promo-portrait-mood-pipeline.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT 1 FROM public.payment_config WHERE key = 'promo_portrait_mood_pipeline' LIMIT 1`
            );
            return (r.rows && r.rows.length > 0);
        }
    },
    {
        id: 'promo-portrait-hybrid-config',
        title: '商攝人像・混合模式獨立模型',
        description: 'payment_config：gemini_model_promo_portrait_hybrid、bfl_flux_model_promo_portrait_hybrid',
        files: ['add-promo-portrait-hybrid-config.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT 1 FROM public.payment_config WHERE key = 'gemini_model_promo_portrait_hybrid' LIMIT 1`
            );
            return (r.rows && r.rows.length > 0);
        }
    },
    {
        id: 'promo-portrait-experiment-flux-config',
        title: '商攝人像・審核友善 FLUX 空景模型',
        description: 'payment_config：bfl_flux_model_promo_portrait_experiment',
        files: ['add-promo-portrait-experiment-flux-config.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT 1 FROM public.payment_config WHERE key = 'bfl_flux_model_promo_portrait_experiment' LIMIT 1`
            );
            return (r.rows && r.rows.length > 0);
        }
    },
    {
        id: 'promo-portrait-stage3-lighting',
        title: '商攝人像・混合／審核友善第三階段光影',
        description: 'payment_config：stage3 開關與 FLUX 模型（預設關、klein-9b）',
        files: ['add-promo-portrait-stage3-lighting.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT 1 FROM public.payment_config WHERE key = 'promo_portrait_hybrid_stage3_enabled' LIMIT 1`
            );
            return (r.rows && r.rows.length > 0);
        }
    },
    {
        id: 'promo-portrait-clear-flux-backup-config',
        title: '商攝人像・清晰模式 FLUX 備援模型',
        description: 'payment_config：bfl_flux_model_promo_portrait_clear（Gemini 400 自動備援）',
        files: ['add-promo-portrait-clear-flux-backup-config.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT 1 FROM public.payment_config WHERE key = 'bfl_flux_model_promo_portrait_clear' LIMIT 1`
            );
            return (r.rows && r.rows.length > 0);
        }
    },
    {
        id: 'promo-portrait-clear-flux-backup-toggle',
        title: '商攝人像・清晰模式 FLUX 備援開關',
        description: 'payment_config：promo_portrait_clear_flux_backup（1=開啟自動備援）',
        files: ['add-promo-portrait-clear-flux-backup-toggle.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT 1 FROM public.payment_config WHERE key = 'promo_portrait_clear_flux_backup' LIMIT 1`
            );
            return (r.rows && r.rows.length > 0);
        }
    },
    {
        id: 'promo-portrait-clear-flux-backup-flux-params',
        title: '商攝人像・清晰 FLUX 備援參數',
        description: 'payment_config：promo_portrait_clear_flux_safety_tolerance、promo_portrait_clear_flux_prompt_upsampling',
        files: ['add-promo-portrait-clear-flux-backup-flux-params.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT 1 FROM public.payment_config WHERE key = 'promo_portrait_clear_flux_safety_tolerance' LIMIT 1`
            );
            return (r.rows && r.rows.length > 0);
        }
    },
    {
        id: 'promo-planning-sim-config',
        title: '商攝・規劃模擬 Gemini 模型與點數',
        description: 'payment_config：gemini_model_promo_planning_sim（Nano Banana 2）、points_promo_planning_sim',
        files: ['add-promo-planning-sim-config.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT 1 FROM public.payment_config WHERE key = 'gemini_model_promo_planning_sim' LIMIT 1`
            );
            return (r.rows && r.rows.length > 0);
        }
    },
    {
        id: 'promo-space-gemini-config',
        title: '商攝・空間 Gemini 模型與點數',
        description: 'payment_config：gemini_model_promo_space_*、points_promo_space_*（含 4K）',
        files: ['add-promo-space-gemini-config.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT 1 FROM public.payment_config WHERE key = 'points_promo_space_layout_gemini' LIMIT 1`
            );
            return (r.rows && r.rows.length > 0);
        }
    },
    {
        id: 'promo-space-eye-level-flux-backup',
        title: '商攝・空間平視 FLUX.2 [max] 備援',
        description: 'payment_config：promo_space_eye_level_engine、bfl_flux_model_promo_space_eye_level（預設 flux-2-max）',
        files: ['add-promo-space-eye-level-flux-backup.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT 1 FROM public.payment_config WHERE key = 'bfl_flux_model_promo_space_eye_level' LIMIT 1`
            );
            return (r.rows && r.rows.length > 0);
        }
    },
    {
        id: 'promo-shoot-modes',
        title: '商攝・人像主題 audience + 8 類 seed',
        description: 'promo_scene_templates.audience、portrait_* 主題',
        files: ['add-promo-shoot-modes.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT 1 FROM public.promo_scene_templates WHERE key = 'portrait_beauty' AND audience = 'portrait' LIMIT 1`
            );
            return (r.rows && r.rows.length > 0);
        }
    },
    {
        id: 'promo-scene-template-is-default',
        title: '情境圖／人像主題預設值',
        description: 'promo_scene_templates.is_default（同 audience 僅一筆）',
        files: ['add-promo-scene-template-is-default.sql'],
        check: async (client) => columnExists(client, 'promo_scene_templates', 'is_default')
    },
    {
        id: 'promo-scene-clean-studio-no-gear-20260912',
        title: '情境圖：乾淨棚拍不要棚燈入鏡',
        description: 'scene_clean_studio 改寫為成品光質，避免 studio lighting 畫出燈具',
        files: ['patch-promo-scene-clean-studio-no-gear-20260912.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'promo_scene_clean_studio_no_gear_20260912' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'promo-camera-param-defaults-by-mode',
        title: '商攝參數・依主題預設值',
        description: 'promo_camera_param_options.meta.default_for_modes（product / space / portrait）',
        files: ['add-promo-camera-param-defaults-by-mode.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT NOT EXISTS (
                    SELECT 1 FROM public.promo_camera_param_options
                    WHERE is_default = true
                      AND (meta IS NULL OR NOT (meta ? 'default_for_modes'))
                ) AS ok`
            );
            return !!r.rows[0]?.ok;
        }
    },
    {
        id: 'promo-portrait-prompt-auto-polish',
        title: '帳號・人像描述自動潤飾開關',
        description: 'profiles.promo_portrait_prompt_auto_polish（預設開；關閉仍攔截、不略過審查）',
        files: ['add-profiles-promo-portrait-prompt-auto-polish.sql'],
        check: async (client) => columnExists(client, 'profiles', 'promo_portrait_prompt_auto_polish')
    },
    {
        id: 'prompt-review-throttle',
        title: '帳號・連續審核攔截降速',
        description: 'profiles.prompt_review_block_streak、prompt_review_throttle_until',
        files: ['add-profiles-prompt-review-throttle.sql'],
        check: async (client) => columnExists(client, 'profiles', 'prompt_review_throttle_until')
    },
    {
        id: 'prompt-review-events',
        title: '描述審核・潤飾與擋下記錄',
        description: 'prompt_review_events（後台檢討用）',
        files: ['add-prompt-review-events.sql'],
        check: async (client) => tableExists(client, 'prompt_review_events')
    },
    {
        id: 'prompt-review-events-api-blocked',
        title: '描述審核・外部生圖 API 阻擋紀錄',
        description: 'prompt_review_events.action 新增 api_blocked',
        files: ['add-prompt-review-events-api-blocked.sql'],
        check: async (client) => {
            if (!(await tableExists(client, 'prompt_review_events'))) return false;
            const r = await client.query(
                "SELECT 1 FROM pg_constraint c JOIN pg_class t ON c.conrelid = t.oid "
                + "WHERE t.relname = 'prompt_review_events' AND c.conname = 'prompt_review_events_action_check' "
                + "AND pg_get_constraintdef(c.oid) LIKE '%api_blocked%'"
            );
            return r.rows.length > 0;
        }
    },
    {
        id: 'prompt-review-events-fallback-refs',
        title: '描述審核・Gemini 400 FLUX 備援成功紀錄',
        description: 'api_blocked_fallback + reference_image_urls + promo_record_id',
        files: ['add-prompt-review-events-fallback-refs.sql'],
        check: async (client) => {
            if (!(await tableExists(client, 'prompt_review_events'))) return false;
            const r = await client.query(
                "SELECT 1 FROM information_schema.columns "
                + "WHERE table_schema = 'public' AND table_name = 'prompt_review_events' "
                + "AND column_name = 'promo_record_id'"
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'promo-space-appeals',
        title: '商攝・空間攝影申訴退點',
        description: 'promo_space_appeals：Beta 讀圖對比 JSON 裁決與退點紀錄',
        files: ['add-promo-space-appeals.sql'],
        check: async (client) => tableExists(client, 'promo_space_appeals')
    },
    {
        id: 'payment-subscription',
        title: '付款訂單訂閱欄位',
        description: 'payment_orders.order_type、metadata；subscription_plans.plan_key（PayPal／綠界月訂）',
        files: ['payment-subscription-migration.sql'],
        check: async (client) => columnExists(client, 'payment_orders', 'order_type')
    },
    {
        id: 'subscription-plan-price-usd',
        title: '訂閱方案美金月費欄位',
        description: 'subscription_plans.price_usd_monthly（PayPal 結帳用，與台幣 price 分開）',
        files: ['add-subscription-plan-price-usd.sql'],
        check: async (client) => columnExists(client, 'subscription_plans', 'price_usd_monthly')
    },
    {
        id: 'subscription-plan-yearly-price',
        title: '訂閱方案牌價年付欄位',
        description: 'subscription_plans.yearly_price_twd / yearly_price_usd（NULL 時 fallback 月費×10）',
        files: ['add-subscription-plan-yearly-price.sql'],
        check: async (client) => columnExists(client, 'subscription_plans', 'yearly_price_twd')
    },
    {
        id: 'user-pricing-entitlements',
        title: '用戶訂閱鎖價（P1-A）',
        description: 'user_pricing_entitlements：年付成交快照與終身鎖折（見 docs/PLAN-pricing-entitlements.md）',
        files: ['add-user-pricing-entitlements.sql', 'add-user-pricing-entitlements-list-discount.sql'],
        check: async (client) => columnExists(client, 'user_pricing_entitlements', 'list_discount_percent')
    },
    {
        id: 'user-pricing-entitlements-list-discount',
        title: '用戶鎖折：牌價年付折扣％',
        description: 'list_discount_percent；locked_amount 改可 NULL（終身鎖折數非鎖絕對價）',
        files: ['add-user-pricing-entitlements-list-discount.sql'],
        check: async (client) => columnExists(client, 'user_pricing_entitlements', 'list_discount_percent')
    },
    {
        id: 'payment-checkout-default-off',
        title: '預設關閉前台付款＋儲值預設',
        description: 'payment_config.payment_checkout_enabled=0、topup_presets 預設 JSON',
        files: ['add-payment-checkout-default-off.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT value FROM public.payment_config WHERE key = 'payment_checkout_enabled' LIMIT 1`
            );
            return r.rows.length > 0 && String(r.rows[0].value).trim() === '0';
        }
    },
    {
        id: 'payment-checkout-currency-switches',
        title: '台幣／美金付款開關分開',
        description: 'payment_checkout_enabled_twd 預設關閉；payment_checkout_enabled_usd 沿用既有總開關',
        files: ['add-payment-checkout-currency-switches.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key IN ('payment_checkout_enabled_twd', 'payment_checkout_enabled_usd')`
            );
            const keys = new Set((r.rows || []).map((row) => row.key));
            return keys.has('payment_checkout_enabled_twd') && keys.has('payment_checkout_enabled_usd');
        }
    },
    {
        id: 'pricing-campaigns',
        title: '訂閱年付限時特價活動',
        description: 'pricing_campaigns、pricing_campaign_yearly_rules（檔期與 tier2/3/4 年付特價；見 docs/PLAN-pricing-campaigns.md）',
        files: ['add-pricing-campaigns.sql'],
        check: async (client) => tableExists(client, 'pricing_campaigns')
    },
    {
        id: 'pricing-campaign-list-discount',
        title: '檔期年付牌價折扣％',
        description: 'pricing_campaign_yearly_rules.list_discount_percent（與整年特價金額二選一）',
        files: ['add-pricing-campaign-list-discount.sql'],
        check: async (client) => columnExists(client, 'pricing_campaign_yearly_rules', 'list_discount_percent')
    },
    {
        id: 'help-guides',
        title: '操作介紹 CMS（資料夾＋文章）',
        description: 'help_guide_folders、help_guide_pages：後台編輯、前台 /help/{folder}/{page}',
        files: ['add-help-guides.sql'],
        check: async (client) => tableExists(client, 'help_guide_pages')
    },
    {
        id: 'help-guides-draft-tree',
        title: '操作介紹草稿樹（未發佈）',
        description: '依功能分類建成資料夾與文章草稿；不覆蓋已存在的 slug，前台在發佈前不會出現',
        files: ['add-help-guides-draft-tree.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'help_guides_draft_tree_20260903' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'help-guides-draft-content',
        title: '操作介紹草稿內文（用途／操作／注意區塊）',
        description: '未發佈文章改為多區塊草稿；不覆蓋已發佈內容',
        files: ['add-help-guides-draft-content.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'help_guides_draft_content_20260903' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'help-guides-promo-portrait-modes-draft',
        title: '操作介紹：商攝人像三種風格草稿',
        description: '新增 portrait-modes 草稿篇；更新未發佈的 portrait 總覽',
        files: ['add-help-guides-promo-portrait-modes-draft.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'help_guides_promo_portrait_modes_20260911' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'help-guides-promo-portrait-modes-20260912',
        title: '操作介紹：人像三種風格對齊現況並發佈',
        description: '更新 portrait-modes／portrait 文案與英文欄，拿掉自動重試，並公開三種風格篇',
        files: ['add-help-guides-promo-portrait-modes-20260912.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'help_guides_promo_portrait_modes_20260912' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'help-guides-promo-portrait-id-pose-20260912',
        title: '操作介紹：證件主題不鎖原圖姿勢',
        description: '人像通用原則含證件／正式主題：姿勢依主題，不寫姿勢維持參考圖',
        files: ['add-help-guides-promo-portrait-id-pose-20260912.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'help_guides_promo_portrait_id_pose_20260912' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'help-guides-promo-portrait-review-20260912',
        title: '操作介紹：人像擋下說明寫進三種風格頁',
        description: '更新 /help/promo-camera/portrait-modes「描述審核與外部擋圖」，供擋下錯誤連結',
        files: ['add-help-guides-promo-portrait-review-20260912.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'help_guides_promo_portrait_review_20260912' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'help-guides-promo-portrait-experiment-20260913',
        title: '操作介紹：人像實驗模式',
        description: 'portrait-modes／portrait 補實驗模式：臉複製較低、較少被當成深偽情色擋下（前台不寫模型名）',
        files: ['add-help-guides-promo-portrait-experiment-20260913.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'help_guides_promo_portrait_experiment_20260913' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'help-guides-promo-portrait-nomodel-20260913',
        title: '操作介紹：人像說明去掉模型名稱',
        description: '若已跑過實驗篇且文案仍有模型名，再跑此則覆寫',
        files: ['add-help-guides-promo-portrait-nomodel-20260913.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'help_guides_promo_portrait_nomodel_20260913' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'help-guides-promo-portrait-scale-experiment-20260913',
        title: '操作介紹：放寬尺度改用實驗模式',
        description: '拿掉不要情色感原則，改引導實驗模式（方案三以上）',
        files: ['add-help-guides-promo-portrait-scale-experiment-20260913.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'help_guides_promo_portrait_scale_experiment_20260913' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'help-guides-promo-portrait-loose-scale-20260913',
        title: '操作介紹：審核友善（大尺度產品）',
        description: '審核友善給大尺度產品用，限方案三／方案四，並更新外部擋圖說明（內部 key 仍為 experiment）',
        files: ['add-help-guides-promo-portrait-loose-scale-20260913.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'help_guides_promo_portrait_loose_scale_20260913' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'help-guides-promo-portrait-loose-scale-account-rate-20260913',
        title: '操作介紹：審核友善全站頻率與禁止裸露',
        description: '寫明審核友善禁止裸露；較忙時頁面才出短提醒',
        files: ['add-help-guides-promo-portrait-loose-scale-account-rate-20260913.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'help_guides_promo_portrait_loose_scale_account_rate_20260913' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'help-guides-promo-portrait-render-style-copy-20260913',
        title: '操作介紹：人像生成風格定位文案',
        description: '擅長／適用導向；無流程說明；混合取消 BETA',
        files: ['add-help-guides-promo-portrait-render-style-copy-20260913.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'help_guides_promo_portrait_render_style_copy_20260913' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'portrait-experiment-label-moderation-friendly-20260913',
        title: '操作介紹：寬鬆尺度改名審核友善',
        description: '已發佈 help 頁 summary／blocks 中英文顯示名更新（內部 key 仍 experiment）',
        files: ['rename-portrait-experiment-label-moderation-friendly-20260913.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'help_guides_portrait_experiment_label_moderation_friendly_20260913' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'help-guides-platform-business-model-20260913',
        title: '操作介紹：平台商業模式（D2B2C／Embed）',
        description: '新增 platform 資料夾與 business-model 定義頁，中英發佈',
        files: ['add-help-guides-platform-business-model-20260913.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'help_guides_platform_business_model_20260913' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'promo-space-use-stage-exhibition-20260913',
        title: '空間用途：舞臺／活動與展覽拆開',
        description: '新增 stage（舞臺／活動空間）；exhibition 顯示改為展覽空間（僅覆寫種子文案）',
        files: ['add-promo-space-use-stage-exhibition-20260913.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'promo_space_use_stage_exhibition_20260913' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'sync-plan-credits-from-topup',
        title: '訂閱每月點數對齊儲值快捷（480／1200）',
        description: '方案二 480、方案三 1200，與金流設定已存的儲值點數同一組；之後兩頁儲存會互相同步',
        files: ['add-sync-plan-credits-from-topup.sql'],
        check: async (client) => {
            const r = await client.query(
                `SELECT key FROM public.payment_config WHERE key = 'plan_credits_synced_from_topup_20260903' LIMIT 1`
            );
            return (r.rows || []).length > 0;
        }
    },
    {
        id: 'ugc-retention',
        title: '免費 UGC 留存（Coldline／存取驅動）',
        description: 'profiles 降級緩衝 + custom_products／product_promo_generations 留存欄位',
        files: ['add-ugc-retention.sql'],
        check: async (client) => columnExists(client, 'custom_products', 'retention_tier')
    },
    {
        id: 'membership-downgrade-notices',
        title: '會員降級通知（稽核留存）',
        description: 'membership_downgrade_notices 表：降級告知與使用者確認時間',
        files: ['add-membership-downgrade-notices.sql'],
        check: async (client) => tableExists(client, 'public.membership_downgrade_notices')
    },
    {
        id: 'ugc-access-events',
        title: 'UGC 點閱／存取事件',
        description: 'ugc_access_events 表：有效存取稽核與後台查詢',
        files: ['add-ugc-access-events.sql'],
        check: async (client) => tableExists(client, 'public.ugc_access_events')
    },
    {
        id: 'ugc-wall-rotation',
        title: '媒體牆小分類輪替標記',
        description: 'wall_rotated_off_at：內部輪替下架，不與免費強制上牆衝突',
        files: ['add-ugc-wall-rotation.sql'],
        check: async (client) => columnExists(client, 'custom_products', 'wall_rotated_off_at')
    }
];

async function columnExists(client, tableName, columnName) {
    const r = await client.query(
        `SELECT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2
        ) AS ok`,
        [tableName, columnName]
    );
    return !!r.rows[0]?.ok;
}

async function tableExists(client, tableName) {
    const r = await client.query(
        `SELECT to_regclass($1) IS NOT NULL AS ok`,
        [`public.${tableName}`]
    );
    return !!r.rows[0]?.ok;
}

function stripSqlComments(sql) {
    return String(sql)
        .replace(/\r\n/g, '\n')
        .split('\n')
        .filter((line) => !/^\s*--/.test(line))
        .join('\n');
}

function splitSqlStatements(sql) {
    const cleaned = stripSqlComments(sql);
    return cleaned
        .split(';')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
}

function readMigrationSql(filename) {
    const full = path.join(DOCS_DIR, filename);
    if (!fs.existsSync(full)) throw new Error('找不到 migration 檔案：' + filename);
    const raw = fs.readFileSync(full, 'utf8');
    return splitSqlStatements(raw);
}

const MIGRATION_RUN_PREREQUISITES = {
    'user-pricing-entitlements-list-discount': ['user-pricing-entitlements'],
    'pricing-campaign-list-discount': ['pricing-campaigns']
};

async function runMigrationById(id, client) {
    const def = MIGRATIONS.find((m) => m.id === id);
    if (!def) throw new Error('未知的 migration：' + id);
    const prereqIds = MIGRATION_RUN_PREREQUISITES[id] || [];
    for (let pi = 0; pi < prereqIds.length; pi++) {
        const preId = prereqIds[pi];
        const preDef = MIGRATIONS.find((m) => m.id === preId);
        if (!preDef) continue;
        let preApplied = false;
        try {
            preApplied = preDef.check ? await preDef.check(client) : false;
        } catch (_) {
            preApplied = false;
        }
        if (!preApplied) {
            await runMigrationById(preId, client);
        }
    }
    const executed = [];
    for (const file of def.files) {
        const statements = readMigrationSql(file);
        for (const stmt of statements) {
            await client.query(stmt);
        }
        executed.push(file);
    }
    const applied = def.check ? await def.check(client) : true;
    try {
        await client.query("NOTIFY pgrst, 'reload schema'");
    } catch (_) {}
    return { id: def.id, title: def.title, files: executed, verified: applied };
}

async function getMigrationStatuses(client) {
    const list = [];
    for (const def of MIGRATIONS) {
        let applied = false;
        try {
            applied = def.check ? await def.check(client) : false;
        } catch (e) {
            applied = false;
        }
        list.push({
            id: def.id,
            title: def.title,
            description: def.description,
            files: def.files,
            applied,
            bundle: def.files.length > 1
        });
    }
    return list;
}

module.exports = {
    MIGRATIONS,
    getMigrationStatuses,
    runMigrationById
};
