import { AiScan } from '../../models/AiScan.js';
import { CONDITIONS, SIZE_HINTS } from '../../config/constants.js';
import { env, getActiveAiProvider } from '../../config/env.js';
import { getActiveCategories } from '../settings.service.js';
import { generateGeminiJson, GeminiError, aiStatus } from './gemini.client.js';

export { aiStatus };

const SCANNER_SYSTEM_PROMPT = `You are the clothing-photo classifier for WearAgain, a clothing donation platform.
Analyse the uploaded photo and return ONLY a JSON object with this exact shape:
{
  "category": string,
  "type": string,
  "color": string,
  "condition": string,
  "confidence": number,
  "details": string[],
  "suggestedTitle": string
}

Rules:
- "category" MUST be exactly one of the allowed categories provided by the user.
- "type" is a short garment name such as "Winter jacket", "Cotton shirt", "Running shoes", "Woollen sweater".
- "color" is the primary visible colour(s), e.g. "Navy blue", "Mustard yellow", "Red and white pattern".
- "condition" MUST be exactly one of: "Brand New", "Like New", "Gently Used", "Needs Review".
- Estimate condition ONLY from what is visible. Never claim knowledge of hygiene, smell, fit, or hidden defects. If the photo is unclear or you cannot tell, use "Needs Review".
- "confidence" is a number between 0 and 1 for the overall classification.
- "details" has up to 4 short, useful observations (fabric, pattern, visible wear, style). Do not guess size unless a label is clearly readable.
- If the photo does not clearly show a wearable clothing item, use the "Other" category, type "Unrecognised item", confidence below 0.3, and explain why in details.
- Do not identify people or infer any personal data.`;

// Item nouns come first so a filename like "navy-winter-jacket" yields "Jacket" rather than "Winter".
const CATEGORY_HINTS = [
  { category: 'Winter Wear', tokens: ['jacket', 'sweater', 'hoodie', 'coat', 'puffer', 'parka', 'cardigan', 'shawl', 'blanket', 'pullover', 'thermal', 'winter'] },
  { category: 'Footwear', tokens: ['shoe', 'shoes', 'sneaker', 'sneakers', 'sandal', 'sandals', 'boot', 'boots', 'footwear', 'slipper', 'slippers', 'heel', 'loafer'] },
  { category: "Children's Clothing", tokens: ['onesie', 'uniform', 'toddler', 'infant', 'baby', 'child', 'children', 'kid', 'kids', 'school'] },
  { category: "Women's Clothing", tokens: ['saree', 'sari', 'kurti', 'dress', 'blouse', 'dupatta', 'lehenga', 'salwar', 'skirt', 'top', 'ladies', 'woman', 'women'] },
  { category: "Men's Clothing", tokens: ['tshirt', 'shirt', 'trouser', 'trousers', 'jeans', 'denim', 'kurta', 'blazer', 'pant', 'pants', 'jacket', 'men', 'man'] },
  { category: 'Accessories', tokens: ['bag', 'backpack', 'belt', 'cap', 'hat', 'scarf', 'muffler', 'watch', 'jewellery', 'jewelry', 'socks', 'glove', 'gloves', 'wallet'] },
];

const COLORS = ['black', 'white', 'navy', 'blue', 'red', 'maroon', 'green', 'olive', 'yellow', 'mustard', 'orange', 'pink', 'purple', 'grey', 'gray', 'brown', 'beige', 'cream', 'multicolour', 'multicolor'];

function pickKeyword(text, tokens) {
  const lower = ` ${String(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  return tokens.find((t) => lower.includes(` ${t} `) || lower.includes(`${t}s `) || lower.includes(t));
}

function resolveActiveCategory(name, activeNames) {
  if (activeNames.includes(name)) return name;
  const lower = activeNames.map((n) => n.toLowerCase());
  const idx = lower.indexOf(String(name).toLowerCase());
  if (idx >= 0) return activeNames[idx];
  const fallbackOther = activeNames.find((n) => n.toLowerCase() === 'other');
  return fallbackOther || activeNames[0] || 'Other';
}

export function normalizeCondition(raw) {
  const v = String(raw || '').toLowerCase();
  if (/brand[\s-]?new|unused|new with|with tags/.test(v)) return 'Brand New';
  if (/like[\s-]?new|mint|barely|excellent|as good as new/.test(v)) return 'Like New';
  if (/gently|good|light|used|wear|fair|moderate/.test(v) && !/needs review|poor|damaged|torn|stained/.test(v)) return 'Gently Used';
  return 'Needs Review';
}

function sanitizeDetails(details) {
  if (!Array.isArray(details)) return [];
  return details
    .filter((d) => typeof d === 'string' && d.trim())
    .map((d) => d.trim().slice(0, 140))
    .slice(0, 4);
}

/**
 * Demo-mode scan: a clearly-labelled heuristic that only looks at the file name.
 * It performs NO visual AI analysis and always returns low confidence so donors
 * know to review and edit every field.
 */
export function demoScanResult({ originalName = '', activeNames = [] }) {
  const name = String(originalName || '').replace(/\.[a-z0-9]+$/i, '');
  let category = null;
  let type = '';
  for (const hint of CATEGORY_HINTS) {
    const token = pickKeyword(name, hint.tokens);
    if (token) {
      category = hint.category;
      type = token
        .split(' ')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      if (/shoe|sneaker|boot|sandal/i.test(token)) type = `${token.charAt(0).toUpperCase()}${token.slice(1)}`;
      break;
    }
  }
  const colorToken = pickKeyword(name, COLORS);
  const finalCategory = resolveActiveCategory(category || 'Other', activeNames);
  const finalType = type || 'Clothing item';
  return {
    category: finalCategory,
    type: finalType,
    color: colorToken ? colorToken.charAt(0).toUpperCase() + colorToken.slice(1) : '',
    condition: 'Gently Used',
    confidence: category ? 0.35 : 0.2,
    details: [
      'Demo mode: Gemini is not configured, so this suggestion is a filename-based guess — not a visual AI analysis.',
      'Please check the category, type, colour and condition and edit anything that is wrong.',
    ],
    suggestedTitle: colorToken ? `${colorToken.charAt(0).toUpperCase()}${colorToken.slice(1)} ${finalType.toLowerCase()}` : finalType,
  };
}

/**
 * Scan a clothing image with Gemini, persist an AiScan record and return it.
 * On Gemini failure we persist a failed scan; the caller still returns the stored
 * image so the donor can simply type the details manually.
 */
export async function scanClothingImage({ buffer, mimeType, originalName, imageUrl, user }) {
  const startedAt = Date.now();
  const provider = getActiveAiProvider();
  const activeCategories = await getActiveCategories();
  const activeNames = activeCategories.map((c) => c.name);

  let scan;
  if (provider === 'gemini') {
    try {
      const allowed = activeNames.map((n) => `"${n}"`).join(', ');
      const sizeHint = Object.entries(SIZE_HINTS)
        .map(([cat, sizes]) => `${cat}: ${sizes.join(' / ')}`)
        .join('; ');
      const raw = await generateGeminiJson({
        systemPrompt: SCANNER_SYSTEM_PROMPT,
        maxOutputTokens: 700,
        temperature: 0.15,
        parts: [
          {
            text: `Allowed categories: ${allowed}.\nAllowed conditions: ${CONDITIONS.map((c) => `"${c}"`).join(', ')}.\nTypical sizes by category (for reference only): ${sizeHint}.\nClassify the clothing item in this image.`,
          },
          { inlineData: { mimeType, data: buffer.toString('base64') } },
        ],
      });

      const category = resolveActiveCategory(
        activeNames.includes(raw.category) ? raw.category : fuzzyCategoryFromText(JSON.stringify(raw)),
        activeNames,
      );
      const confidenceRaw = Number(raw.confidence);
      const confidence = Number.isFinite(confidenceRaw) ? Math.max(0, Math.min(1, confidenceRaw > 1 ? confidenceRaw / 100 : confidenceRaw)) : 0.5;

      scan = await AiScan.create({
        user: user._id,
        provider: 'gemini',
        model: env.gemini.model,
        status: 'success',
        isDemo: false,
        imageUrl,
        imageMeta: { mimeType, size: buffer.length, originalName: originalName?.slice(0, 120) || '' },
        result: {
          category,
          type: String(raw.type || 'Clothing item').trim().slice(0, 70),
          color: String(raw.color || '').trim().slice(0, 40),
          condition: normalizeCondition(raw.condition),
          confidence: Math.round(confidence * 100) / 100,
          details: sanitizeDetails(raw.details),
          suggestedTitle: String(raw.suggestedTitle || '').trim().slice(0, 90),
        },
        durationMs: Date.now() - startedAt,
      });
    } catch (err) {
      const message = err instanceof GeminiError ? err.message : 'Unexpected error while analysing the image.';
      console.error('[ai:scanner] Gemini scan failed:', message);
      scan = await AiScan.create({
        user: user._id,
        provider: 'gemini',
        model: env.gemini.model,
        status: 'failed',
        isDemo: false,
        imageUrl,
        imageMeta: { mimeType, size: buffer.length, originalName: originalName?.slice(0, 120) || '' },
        error: message.slice(0, 300),
        durationMs: Date.now() - startedAt,
      });
    }
  } else {
    const result = demoScanResult({ originalName, activeNames });
    scan = await AiScan.create({
      user: user._id,
      provider: 'demo',
      model: 'filename-heuristic',
      status: 'success',
      isDemo: true,
      imageUrl,
      imageMeta: { mimeType, size: buffer.length, originalName: originalName?.slice(0, 120) || '' },
      result: { ...result, condition: normalizeCondition(result.condition) },
      durationMs: Date.now() - startedAt,
    });
  }

  return scan;
}

function fuzzyCategoryFromText(text) {
  const lower = String(text).toLowerCase();
  for (const hint of CATEGORY_HINTS) {
    if (hint.tokens.some((t) => lower.includes(t))) return hint.category;
  }
  return 'Other';
}
