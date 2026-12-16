-- 材料組合配色範例：新增「金屬色」「木質色」類型＋雙色／三色範例
-- 可重複執行（type 依 name 去重；配色依 type_id+name+color_count 去重）
-- 前置：material-color-palettes／ratios／notes／i18n 已建表

-- =========================================================
-- 1) 風格類型
-- =========================================================
INSERT INTO public.material_color_palette_types (name, name_en, sort_order, is_active)
SELECT v.name, v.name_en, v.sort_order, true
FROM (VALUES
    ('金屬色', 'Metal Tones', 140),
    ('木質色', 'Wood Tones', 150)
) AS v(name, name_en, sort_order)
WHERE NOT EXISTS (
    SELECT 1 FROM public.material_color_palette_types t WHERE t.name = v.name
);

-- =========================================================
-- 2) 雙色
-- =========================================================
WITH new_dual (type_name, name, name_en, primary_hex, accent_hex, ratio_preset, ratio_percents, note, note_en, sort_order) AS (
    VALUES
    -- 金屬色
    ('金屬色', '不鏽鋼銀 + 炭黑', 'Stainless Silver + Charcoal', '#C0C4C8', '#2B2B2B', 'dual_75_25', '[75,25]'::jsonb, '冷調金屬感，五金／殼件常見', 'Cool metallic feel, common on hardware and casings', 10),
    ('金屬色', '鋁銀 + 太空灰', 'Aluminum Silver + Space Grey', '#D8DADF', '#6E6E73', 'dual_75_25', '[75,25]'::jsonb, '科技極簡金屬層次', 'Minimal tech metal layering', 20),
    ('金屬色', '黃銅 + 深咖啡', 'Brass + Deep Coffee', '#C4A35A', '#3E2723', 'dual_75_25', '[75,25]'::jsonb, '暖金五金配深木感底', 'Warm brass hardware over a deep wood-like base', 30),
    ('金屬色', '古銅 + 黑', 'Antique Copper + Black', '#B87333', '#1A1A1A', 'dual_75_25', '[75,25]'::jsonb, '復古銅面，沉穩工業風', 'Antique copper with a composed industrial feel', 40),
    ('金屬色', '玫瑰金 + 象牙白', 'Rose Gold + Ivory', '#B76E79', '#F5F0E6', 'dual_75_25', '[75,25]'::jsonb, '柔和金屬光澤，飾品／精品常見', 'Soft metallic sheen, common on jewelry and luxury accents', 50),
    ('金屬色', '香檳金 + 曜石黑', 'Champagne Gold + Obsidian', '#D4B98C', '#0D0D0D', 'dual_50_50', '[50,50]'::jsonb, '經典精品金屬對比', 'Classic luxury metal contrast', 60),
    ('金屬色', '鈦灰 + 珍珠白', 'Titanium Grey + Pearl White', '#8A8F96', '#F2F2F0', 'dual_75_25', '[75,25]'::jsonb, '現代鈦金屬質感', 'Modern titanium finish', 70),
    ('金屬色', '青銅 + 橄欖綠', 'Bronze + Olive', '#8C7853', '#4B5320', 'dual_75_25', '[75,25]'::jsonb, '古典青銅配大地綠', 'Classical bronze with earthy olive', 80),
    ('金屬色', '槍金屬 + 黑', 'Gunmetal + Black', '#53565A', '#1A1A1A', 'dual_75_25', '[75,25]'::jsonb, '深灰金屬，機能／工具感', 'Deep gunmetal for a functional, tool-like look', 90),
    ('金屬色', '純銀 + 淺灰', 'Fine Silver + Light Grey', '#E8E8EA', '#B0B3B8', 'dual_75_25', '[75,25]'::jsonb, '高亮銀面配中性灰', 'Bright silver with neutral grey', 100),
    ('金屬色', '拋光金 + 酒紅', 'Polished Gold + Burgundy', '#D4AF37', '#5C1A24', 'dual_75_25', '[75,25]'::jsonb, '華麗金屬點綴深色主體', 'Ornate metal accent on a deep body color', 110),
    ('金屬色', '陽極藍鋁 + 銀', 'Anodized Blue Aluminum + Silver', '#3A6EA5', '#C8CCD0', 'dual_75_25', '[75,25]'::jsonb, '陽極處理金屬色，科技配件感', 'Anodized metal tone for tech accessories', 120),

    -- 木質色
    ('木質色', '胡桃木 + 米白', 'Walnut + Off-White', '#5C4033', '#F3EDE3', 'dual_75_25', '[75,25]'::jsonb, '深胡桃配淺米，家具／家居常見', 'Deep walnut with soft off-white, common in furniture', 10),
    ('木質色', '橡木 + 淺灰', 'Oak + Light Grey', '#C4A574', '#C8C9CC', 'dual_75_25', '[75,25]'::jsonb, '淺橡木自然紋理感', 'Light oak with a natural grain feel', 20),
    ('木質色', '櫻桃木 + 奶油白', 'Cherry Wood + Cream', '#A0522D', '#F7F1E5', 'dual_75_25', '[75,25]'::jsonb, '暖紅木調，溫潤居家風', 'Warm reddish wood for a cozy home feel', 30),
    ('木質色', '柚木 + 沙色', 'Teak + Sand', '#B8860B', '#D2B48C', 'dual_75_25', '[75,25]'::jsonb, '熱帶柚木配沙色', 'Tropical teak with sand tones', 40),
    ('木質色', '楓木 + 白', 'Maple + White', '#E8D5B7', '#F7F7F5', 'dual_75_25', '[75,25]'::jsonb, '淺亮木色，北歐清爽感', 'Pale bright wood for a fresh Nordic feel', 50),
    ('木質色', '紅木 + 深棕', 'Mahogany + Deep Brown', '#6B2D2D', '#3E2723', 'dual_75_25', '[75,25]'::jsonb, '古典紅木層次', 'Classical mahogany depth', 60),
    ('木質色', '竹色 + 米', 'Bamboo + Rice Beige', '#D4C4A8', '#EDE4D4', 'dual_75_25', '[75,25]'::jsonb, '竹材淺暖色，自然環保感', 'Light warm bamboo for a natural eco feel', 70),
    ('木質色', '松木 + 亞麻', 'Pine + Linen', '#DEB887', '#E6DCC8', 'dual_75_25', '[75,25]'::jsonb, '柔和松木配亞麻布感', 'Soft pine with a linen-like accent', 80),
    ('木質色', '烏木 + 香檳金', 'Ebony + Champagne Gold', '#2C1810', '#D4B98C', 'dual_75_25', '[75,25]'::jsonb, '深烏木配金屬點綴', 'Deep ebony with metal accent', 90),
    ('木質色', '白蠟木 + 灰', 'Ash + Grey', '#D9CBB5', '#9A9A9A', 'dual_75_25', '[75,25]'::jsonb, '現代白蠟木配中性灰', 'Modern ash with neutral grey', 100),
    ('木質色', '核桃深褐 + 卡其', 'Dark Walnut + Khaki', '#4A3728', '#C3A473', 'dual_75_25', '[75,25]'::jsonb, '深木配卡其，戶外／旅行感', 'Dark wood with khaki for an outdoor / travel feel', 110),
    ('木質色', '橡木淺金 + 橄欖', 'Light Oak Gold + Olive', '#C9AE7C', '#6B7F4A', 'dual_75_25', '[75,25]'::jsonb, '自然木綠搭配，植栽／居家風', 'Natural wood-green pairing for plant / home styles', 120)
)
INSERT INTO public.material_color_palettes (
    owner_scope, owner_user_id, type_id, type_text, name, name_en, note, note_en,
    color_count, primary_hex, accent_hex, tertiary_hex, ratio_preset, ratio_percents, sort_order, is_active, updated_at
)
SELECT 'platform', NULL, t.id, NULL, nd.name, nd.name_en, nd.note, nd.note_en,
    2, nd.primary_hex, nd.accent_hex, NULL, nd.ratio_preset, nd.ratio_percents, nd.sort_order, true, now()
FROM new_dual nd
JOIN public.material_color_palette_types t ON t.name = nd.type_name
WHERE NOT EXISTS (
    SELECT 1 FROM public.material_color_palettes p
    WHERE p.owner_scope = 'platform' AND p.type_id = t.id AND p.name = nd.name AND p.color_count = 2
);

-- =========================================================
-- 3) 三色
-- =========================================================
WITH new_tri (type_name, name, name_en, primary_hex, pct1, accent_hex, pct2, tertiary_hex, pct3, note, note_en, sort_order) AS (
    VALUES
    ('金屬色', '不鏽鋼銀 + 炭黑 + 香檳金', 'Stainless Silver + Charcoal + Champagne Gold', '#C0C4C8', 55, '#2B2B2B', 30, '#D4B98C', 15, '銀黑主體，金色限五金小面積', 'Silver-black body, gold limited to small hardware', 10),
    ('金屬色', '黃銅 + 深咖啡 + 米白', 'Brass + Deep Coffee + Off-White', '#C4A35A', 40, '#3E2723', 40, '#F3EDE3', 20, '暖金與深褐，米白中和', 'Warm brass and deep brown, off-white for balance', 20),
    ('金屬色', '玫瑰金 + 象牙白 + 淺灰', 'Rose Gold + Ivory + Light Grey', '#B76E79', 45, '#F5F0E6', 35, '#C4C6C8', 20, '柔和金屬三色，飾品感', 'Soft metallic trio with a jewelry feel', 30),
    ('金屬色', '槍金屬 + 黑 + 鈦灰', 'Gunmetal + Black + Titanium Grey', '#53565A', 45, '#1A1A1A', 35, '#8A8F96', 20, '深冷金屬層次，機能工具感', 'Cool deep metal layers for a tool-like feel', 40),
    ('金屬色', '鋁銀 + 陽極藍 + 太空灰', 'Aluminum Silver + Anodized Blue + Space Grey', '#D8DADF', 40, '#3A6EA5', 35, '#6E6E73', 25, '科技陽極金屬三色', 'Tech anodized metal trio', 50),
    ('金屬色', '古銅 + 黑 + 橄欖綠', 'Antique Copper + Black + Olive', '#B87333', 45, '#1A1A1A', 35, '#4B5320', 20, '復古銅面配大地綠點綴', 'Antique copper with earthy olive accent', 60),

    ('木質色', '胡桃木 + 米白 + 淺灰', 'Walnut + Off-White + Light Grey', '#5C4033', 50, '#F3EDE3', 30, '#C8C9CC', 20, '深木主體，米白／灰做配色層次', 'Deep wood body with off-white and grey layering', 10),
    ('木質色', '橡木 + 沙色 + 橄欖', 'Oak + Sand + Olive', '#C4A574', 50, '#D2B48C', 30, '#6B7F4A', 20, '自然木調配綠意', 'Natural wood tones with a touch of green', 20),
    ('木質色', '櫻桃木 + 奶油白 + 深棕', 'Cherry Wood + Cream + Deep Brown', '#A0522D', 50, '#F7F1E5', 30, '#3E2723', 20, '暖紅木三色層次', 'Warm reddish wood trio', 30),
    ('木質色', '竹色 + 米 + 亞麻', 'Bamboo + Rice Beige + Linen', '#D4C4A8', 45, '#EDE4D4', 35, '#E6DCC8', 20, '淺暖竹材三色，自然環保感', 'Light warm bamboo trio with an eco feel', 40),
    ('木質色', '烏木 + 香檳金 + 米白', 'Ebony + Champagne Gold + Off-White', '#2C1810', 55, '#D4B98C', 25, '#F3EDE3', 20, '深烏木配金屬與淺色中和', 'Deep ebony with metal and light balance', 50),
    ('木質色', '楓木 + 白 + 灰', 'Maple + White + Grey', '#E8D5B7', 50, '#F7F7F5', 30, '#9A9A9A', 20, '淺木清爽三色，北歐居家風', 'Pale wood trio for a fresh Nordic home feel', 60)
)
INSERT INTO public.material_color_palettes (
    owner_scope, owner_user_id, type_id, type_text, name, name_en, note, note_en,
    color_count, primary_hex, accent_hex, tertiary_hex, ratio_preset, ratio_percents, sort_order, is_active, updated_at
)
SELECT 'platform', NULL, t.id, NULL, nt.name, nt.name_en, nt.note, nt.note_en,
    3, nt.primary_hex, nt.accent_hex, nt.tertiary_hex, 'tri_custom', jsonb_build_array(nt.pct1, nt.pct2, nt.pct3), nt.sort_order, true, now()
FROM new_tri nt
JOIN public.material_color_palette_types t ON t.name = nt.type_name
WHERE NOT EXISTS (
    SELECT 1 FROM public.material_color_palettes p
    WHERE p.owner_scope = 'platform' AND p.type_id = t.id AND p.name = nt.name AND p.color_count = 3
);
