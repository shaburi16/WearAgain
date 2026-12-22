import { ChatbotConversation } from '../../models/ChatbotConversation.js';
import { Donation } from '../../models/Donation.js';
import { Ngo } from '../../models/Ngo.js';
import { NgoRequirement } from '../../models/NgoRequirement.js';
import { DONATION_STATUS_LABELS, CONDITIONS, CONDITION_DESCRIPTIONS, PICKUP_SLOTS, SIZE_HINTS, MATCHING } from '../../config/constants.js';
import { getSettings } from '../settings.service.js';
import { getActiveAiProvider } from '../../config/env.js';
import { ApiError } from '../../utils/errors.js';
import { randomSessionId } from '../ids.service.js';
import { generateGeminiText } from './gemini.client.js';
import { aiStatus } from './gemini.client.js';

const DEFAULT_SUGGESTIONS = [
  'How do I donate clothes?',
  'Which clothes are accepted?',
  'How does NGO matching work?',
  'How do I track my donation?',
];

/* ------------------------------------------------------------------ */
/* Context builders                                                    */
/* ------------------------------------------------------------------ */

async function buildPlatformContext() {
  const settings = await getSettings();
  return {
    platformName: settings.platformName,
    supportEmail: settings.supportEmail,
    supportPhone: settings.supportPhone,
    categories: settings.categories.filter((c) => c.active).map((c) => ({ name: c.name, description: c.description })),
    conditions: CONDITIONS.map((c) => ({ name: c, description: CONDITION_DESCRIPTIONS[c] })),
    sizeHints: SIZE_HINTS,
    pickupSlots: PICKUP_SLOTS,
    donationRules: {
      maxItemsPerDonation: settings.donation.maxItemsPerDonation,
      maxImagesPerItem: settings.donation.maxImagesPerItem,
      autoMatchThreshold: settings.donation.autoMatchThreshold,
      minPickupLeadDays: settings.donation.minPickupLeadDays,
      maxPickupLeadDays: settings.donation.maxPickupLeadDays,
    },
    matching: {
      type: 'Transparent rule-based scoring (NOT machine learning).',
      version: MATCHING.version,
      weights: MATCHING.weights,
      criteria: [
        'Clothing category vs the NGO’s active requirements',
        'Item type specificity (e.g. “winter jacket” vs a general category need)',
        'Size suitability',
        'Condition suitability (Needs Review items score lower)',
        'Current need & urgency of the NGO requirement',
        'NGO availability & capacity (open donation slots)',
        'Location & service area',
      ],
    },
    lifecycle: Object.values(DONATION_STATUS_LABELS),
    guidelines: settings.policies.donationGuidelines,
    privacySummary: settings.policies.privacyPolicy,
    termsSummary: settings.policies.termsOfService,
  };
}

async function buildUserContext(user) {
  if (!user) return { loggedIn: false, note: 'Visitor is not signed in.' };
  const base = { loggedIn: true, firstName: user.name.split(' ')[0], role: user.role };
  try {
    if (user.role === 'donor') {
      const [donations, total] = await Promise.all([
        Donation.find({ donor: user._id })
          .sort({ createdAt: -1 })
          .limit(5)
          .populate('items', 'category type quantity size')
          .populate('ngo', 'orgName'),
        Donation.countDocuments({ donor: user._id, status: { $ne: 'draft' } }),
      ]);
      base.totalSubmittedDonations = total;
      base.latestDonations = donations.map((d) => ({
        code: d.code,
        status: DONATION_STATUS_LABELS[d.status] || d.status,
        matchedNgo: d.ngo?.orgName || null,
        preferredPickupDate: d.preferredPickupDate ? d.preferredPickupDate.toISOString().slice(0, 10) : null,
        items: (d.items || []).map((i) => `${i.quantity} × ${i.type}`),
        totalQuantity: d.totalQuantity,
        submittedAt: d.submittedAt ? d.submittedAt.toISOString().slice(0, 10) : null,
      }));
    } else if (user.role === 'ngo') {
      const ngo = await Ngo.findOne({ user: user._id });
      if (ngo) {
        base.organisation = ngo.orgName;
        base.verificationStatus = ngo.status;
        base.activeRequirements = await NgoRequirement.countDocuments({ ngo: ngo._id, status: 'active' });
        base.incomingAwaitingResponse = await Donation.countDocuments({ ngo: ngo._id, status: 'matched' });
      }
    }
  } catch (err) {
    console.error('[ai:chat] could not build user context:', err.message);
  }
  return base;
}

/* ------------------------------------------------------------------ */
/* Offline FAQ engine (used when Gemini is not configured/unavailable) */
/* ------------------------------------------------------------------ */

function wordRegex(keyword) {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
}

function buildIntents(platform, userContext) {
  const s = platform;
  const threshold = s.donationRules.autoMatchThreshold;
  const cats = s.categories.map((c) => `• ${c.name} — ${c.description}`).join('\n');
  const latest =
    userContext.latestDonations && userContext.latestDonations.length
      ? userContext.latestDonations
          .map(
            (d) =>
              `• ${d.code} — ${d.status}${d.matchedNgo ? ` with ${d.matchedNgo}` : ''}${d.items.length ? ` (${d.items.join(', ')})` : ''}`,
          )
          .join('\n')
      : '';

  return [
    {
      id: 'greeting',
      keywords: ['hi', 'hello', 'hey', 'namaste', 'good morning', 'good afternoon', 'good evening'],
      answer: `Hello${userContext.firstName ? ` ${userContext.firstName}` : ''}! I'm the ${s.platformName} helper. I can explain how to donate clothes, which items are accepted, how NGO matching works, pickup and tracking, or account questions. What would you like to know?`,
    },
    {
      id: 'thanks',
      keywords: ['thanks', 'thank you', 'great', 'awesome', 'helpful'],
      answer: "You're very welcome! If anything else comes up, feel free to ask.",
    },
    {
      id: 'status',
      keywords: ['my donation status', 'status of my donation', 'where is my donation', 'track my donation', 'my donations', 'my pickup', 'latest donation', 'donation status'],
      answer: () => {
        if (!userContext.loggedIn) {
          return `To see live donation status, please sign in to your donor account. Every donation then shows its current status under My Donations → Track.\n\nIf you are not signed in, you can still ask me how the donation process works.`;
        }
        if (userContext.role !== 'donor') {
          return 'Donation tracking is available from a donor account. Your current role does not have donor donations, so I cannot show personal donation statuses here.';
        }
        if (!latest) {
          return 'You have not submitted a donation yet. Head to "Donate Clothes" in your dashboard to create your first one — I can walk you through each step.';
        }
        return `Here are your latest donations from your WearAgain account:\n${latest}\n\nOpen My Donations in your dashboard to see the full tracking timeline, pickup details and updates.`;
      },
    },
    {
      id: 'matching',
      keywords: ['match', 'matching', 'how are ngos chosen', 'how do you choose ngo', 'recommend ngo', 'ngo match', 'which ngo', 'score', 'ai match'],
      answer: `NGO matching uses a transparent rule-based scoring engine (version ${s.matching.version}) — it is not machine learning, and every score is explained.\n\nYour items are compared against verified NGOs’ active clothing requirements across seven criteria: category (${s.matching.weights.category} pts), item type specificity (${s.matching.weights.typeSpecificity}), size (${s.matching.weights.size}), condition (${s.matching.weights.condition}), current need & urgency (${s.matching.weights.need}), availability/capacity (${s.matching.weights.capacity}) and location (${s.matching.weights.location}) — up to 100 points.\n\nIf the best match scores ${threshold}/100 or more, the donation is assigned automatically. Below that, the WearAgain team reviews it and assigns an NGO manually. You can see the full score breakdown for each recommendation under NGO Matches.`,
    },
    {
      id: 'conditions',
      keywords: ['condition', 'conditions', 'quality', 'worn', 'torn', 'damaged', 'brand new', 'like new', 'gently used', 'needs review', 'wearable', 'used clothes'],
      answer: `When you list an item you choose one of four conditions:\n• Brand New — ${CONDITION_DESCRIPTIONS['Brand New']}\n• Like New — ${CONDITION_DESCRIPTIONS['Like New']}\n• Gently Used — ${CONDITION_DESCRIPTIONS['Gently Used']}\n• Needs Review — ${CONDITION_DESCRIPTIONS['Needs Review']}\n\nThe AI scanner only estimates condition from the photo and may get it wrong — you always review and confirm the final value before submitting. Please donate clean, dry, wearable items; NGOs inspect everything before distributing and redirect unsuitable items to textile recycling partners.`,
    },
    {
      id: 'how_to_donate',
      keywords: ['how do i donate', 'how to donate', 'donate clothes', 'start donating', 'give clothes', 'upload clothes', 'how can i donate', 'donate', 'process', 'how it works', 'steps'],
      answer: `Donating on ${s.platformName} takes about five minutes:\n1. Sign in as a donor and open "Donate Clothes".\n2. Add each clothing item — upload a photo so the AI scanner can suggest the category, type, colour and condition. Review and edit every field; AI suggestions are never final.\n3. Choose your pickup address, preferred date (at least ${s.donationRules.minPickupLeadDays} day ahead) and a time slot.\n4. Submit. The rule-based matching engine compares your items with verified NGOs' active requirements and assigns the best match automatically when it scores ${threshold}/100 or more; otherwise our team assigns one manually.\n5. The NGO confirms a pickup slot, collects your clothes, and you follow each step in My Donations.`,
    },
    {
      id: 'categories',
      keywords: ['categories', 'category', 'what clothes', 'which clothes', 'accepted', 'accept', 'what can i donate', 'items accepted', 'which items', 'types of clothes'],
      answer: `WearAgain currently accepts these clothing categories:\n${cats}\n\nEach item also needs a type, size, quantity and condition. If you are unsure which category fits, pick the closest one — the NGO can correct it during review.`,
    },
    {
      id: 'pickup',
      keywords: ['pickup', 'pick up', 'pick-up', 'schedule', 'reschedule', 'slot', 'timing', 'when will you collect', 'address change', 'change address'],
      answer: `How pickup works:\n• When you submit a donation you choose a preferred pickup date and one of these slots: ${s.pickupSlots.join(' | ')}.\n• After an NGO is matched, they review the items and confirm a pickup slot. You'll get a notification and see the confirmed date under Pickup Tracking.\n• Pickups are usually planned for a date between ${s.donationRules.minPickupLeadDays} and ${s.donationRules.maxPickupLeadDays} days from submission.\n• If plans change, the NGO can propose a new slot from their dashboard and you'll be notified. For urgent changes, use Help & Support so the team can coordinate with the NGO.\n\nPlease keep the items packed and someone available at the address during the slot.`,
    },
    {
      id: 'tracking',
      keywords: ['track', 'tracking', 'status', 'timeline', 'where are my clothes', 'updates', 'how long does it take', 'how long'],
      answer: `Every donation has a live tracking timeline in your dashboard under My Donations → Track. The stages are:\nSubmitted → Matched → Pickup Scheduled → Picked Up → In Transit → Delivered → Completed.\n\nYou'll also receive notifications at each key step (matching, pickup confirmation, rescheduling, delivery and completion). Timing depends on the NGO's pickup schedule and how far your address is from them — I can't promise a specific delivery date, but you'll see every update in your timeline.`,
    },
    {
      id: 'ngo_register',
      keywords: ['register ngo', 'ngo registration', 'register as ngo', 'register my ngo', 'organisation registration', 'organization registration', 'list my ngo', 'partner as ngo', 'verification', 'verify ngo', 'become a partner', 'partner with'],
      answer: `NGOs register separately from donors:\n1. Open the NGO registration page and share your organisation name, registration number and type, contact person, address, a short description, and verification documents (e.g. registration certificate, PAN, 80G certificate if available, address proof).\n2. Add your initial clothing requirements — category, size, quantity needed and urgency.\n3. Your application stays "Pending" until a WearAgain admin reviews the documents. You can sign in to update your profile while waiting.\n4. Once approved, you can receive matched donations, confirm pickups, record distributions and track your impact.\n\nDocuments are stored privately and only reviewed by administrators.`,
    },
    {
      id: 'account',
      keywords: ['password', 'forgot', 'reset', 'login', 'log in', 'sign in', 'account', 'email change', 'change email', 'profile', 'deactivate', 'delete account'],
      answer: `For account help:\n• Forgot your password? Use "Forgot password?" on the sign-in page to get a secure reset link (valid for 30 minutes).\n• You can update your name, email, phone number, profile photo, saved addresses, password and notification preferences under Profile Settings.\n• If your account has been deactivated, or you want it removed, contact ${s.supportEmail} from your registered email address.\n\nI can't change account details directly — these steps keep your account secure.`,
    },
    {
      id: 'privacy',
      keywords: ['privacy', 'safe', 'safety', 'data', 'share my address', 'share my phone', 'documents', 'secure', 'who sees'],
      answer: `Your privacy matters:\n• Your phone number and pickup address are shared only with the NGO matched to your donation, so they can coordinate the pickup.\n• NGO verification documents are stored privately and are accessible only to authorised WearAgain administrators.\n• Admins do not see your password, and AI scanner logs used for monitoring exclude your contact details.\n\nYou can review the full approach in our Privacy Policy linked in the footer, or ask the team at ${s.supportEmail}.`,
    },
    {
      id: 'guidelines',
      keywords: ['guidelines', 'prepare', 'pack', 'packing', 'clean', 'wash', 'what should i do before', 'tips', 'do i need to wash'],
      answer: `Before pickup, please:\n• Wash and fully dry all items.\n• Check pockets and remove personal belongings.\n• Pack items in a bag or box — if possible, label it with your donation code.\n• Mark anything with minor flaws as "Needs Review" and mention it in the item description.\n• Keep the package dry and ready during your confirmed pickup slot.\n\nPlatform guidance: ${s.guidelines}`,
    },
    {
      id: 'cancel',
      keywords: ['cancel', 'withdraw', 'delete donation', 'reject', 'declined', 'not accepted', 'cannot accept'],
      answer: `Cancelling a donation:\n• While a donation is a draft or still under review (not yet matched), you can cancel it from My Donations.\n• Once an NGO has accepted it and a pickup is scheduled, please contact WearAgain support at ${s.supportEmail} so we can coordinate with the NGO.\n\nIf an NGO declines a donation, you'll be notified with their reason, and the platform automatically tries the next best match or asks our team to assign another NGO.`,
    },
    {
      id: 'impact',
      keywords: ['impact', 'distribution', 'distributed', 'who gets', 'beneficiaries', 'beneficiary', 'what happens to my clothes', 'where do my clothes go', 'recycling', 'sustainability', 'environment'],
      answer: `After an NGO receives your donation, they record what was distributed, when, to which beneficiary group and roughly how many people were reached. Those records power the impact numbers on Our Impact and in your dashboard.\n\nItems that are unsuitable for wear are redirected to textile recycling partners rather than discarded. Every completed donation adds to the total clothes donated and people reached figures shown on the homepage — those numbers come straight from the live database.`,
    },
    {
      id: 'contact',
      keywords: ['contact', 'support', 'help', 'human', 'email', 'phone', 'complain', 'complaint', 'feedback', 'talk to someone'],
      answer: `The WearAgain team is happy to help:\n• Email: ${s.supportEmail}\n• Phone: ${s.supportPhone}\n• Signed-in donors and NGOs can also use "Help & Support" in the dashboard to send a message — replies appear in your notifications.\n\nFor donation-specific issues, include your donation code so we can look into it faster.`,
    },
    {
      id: 'sizes',
      keywords: ['size', 'sizes', 'measurement', 'fit', 'what size'],
      answer: 'Size options adapt to the category you pick:\n• Adult clothing: XS, S, M, L, XL, XXL, 3XL, Free Size\n• Children’s clothing: 0–2Y, 2–5Y, 5–8Y, 8–12Y, 12–15Y\n• Footwear: UK 3 to UK 12\n• Accessories/Other: One Size, Small, Medium, Large, Mixed\n\nIf a garment has no label, choose the closest size and mention any fit details in the description.',
    },
    {
      id: 'ai_scanner',
      keywords: ['scanner', 'ai', 'scan', 'gemini', 'photo', 'image', 'detect', 'identify'],
      answer: `The AI Clothing Scanner looks at your photo and suggests a category, clothing type, visible colour, an estimated condition and a few helpful details. You always review and edit the suggestions before saving an item — the AI never makes the final decision about quality.\n\nIf the AI service is unavailable or the photo is unclear, the form falls back to manual entry. When WearAgain runs in demo mode (no Gemini API key configured), the scan is a clearly-labelled filename-based guess, not a real visual analysis.`,
    },
  ];
}

function answerFromFaq(message, { platform, userContext, pageContext }) {
  const text = String(message || '').toLowerCase();
  const intents = buildIntents(platform, userContext);

  let best = null;
  let bestScore = 0;
  for (const intent of intents) {
    let score = 0;
    for (const kw of intent.keywords) {
      if (wordRegex(kw).test(text)) score += kw.includes(' ') ? 2 : 1;
    }
    if (score > bestScore) {
      best = intent;
      bestScore = score;
    }
  }

  let answer;
  if (best) {
    answer = typeof best.answer === 'function' ? best.answer() : best.answer;
  } else {
    answer = `I'm the ${platform.platformName} offline guide, so I can help with a focused set of topics: donating clothes, accepted categories, condition guidelines, how NGO matching works, pickups, tracking, NGO registration and account questions.\n\nTry asking something like "How do I donate?" or "How does NGO matching work?". For anything else, reach the team at ${platform.supportEmail}.`;
  }

  // Small contextual nudge when the visitor is browsing a dashboard page.
  if (best?.id === 'how_to_donate' && pageContext === 'donate-page') {
    answer += '\n\nYou are already on the Donate Clothes page — start by adding your first item above.';
  }

  const suggestions =
    best?.id === 'status' && userContext.loggedIn
      ? ['How does NGO matching work?', 'What happens at pickup?', 'How do I pack my clothes?']
      : DEFAULT_SUGGESTIONS;

  return { answer, suggestions, intent: best?.id || 'fallback' };
}

/* ------------------------------------------------------------------ */
/* Main entry point                                                    */
/* ------------------------------------------------------------------ */

function buildGeminiSystemPrompt(platform, userContext) {
  return `You are "The Thread", the friendly donation assistant for WearAgain, an AI-powered clothing donation platform that connects donors with verified NGOs in India.

STRICT RULES:
- Answer using ONLY the platform information and signed-in user context provided below. Never invent platform features, policies, prices, statuses, timelines or promises.
- For live personal donation data, use the provided user context. If it is missing or does not contain the answer, say you cannot see that in the account here and tell the user where to look in their dashboard (e.g. My Donations, Pickup Tracking, NGO Matches).
- Never claim a pickup will happen at a specific time or that a donation is approved unless the context explicitly says so.
- The NGO matching system is transparent rule-based scoring, NOT machine learning. The AI clothing scanner only suggests fields; donors always review and confirm.
- You cannot perform actions (cancel, reschedule, change account details). Direct the user to the right dashboard page or support contact.
- Stay on topic: WearAgain, clothing donation, NGOs, pickup, tracking, account guidance. Politely decline unrelated requests.
- If the user is a guest and asks about their own donation, ask them to sign in first.
- Keep replies under 140 words. Use short paragraphs and "•" bullets where helpful. Do not use markdown headings or tables. Refer to yourself as the WearAgain assistant, not as Gemini.

PLATFORM INFORMATION:
${JSON.stringify(platform, null, 1)}

SIGNED-IN USER CONTEXT:
${JSON.stringify(userContext, null, 1)}`;
}

/**
 * Handle one chat turn. Persists the conversation and returns the assistant reply.
 */
export async function handleChat({ message, sessionId, user, pageContext = '' }) {
  const text = String(message || '').trim().slice(0, 1000);
  if (!text) throw ApiError.badRequest('Please type a message first.', 'EMPTY_MESSAGE');

  let conversation = null;
  if (sessionId && typeof sessionId === 'string') {
    conversation = await ChatbotConversation.findOne({ sessionId });
  }
  if (conversation) {
    if (conversation.user && (!user || String(conversation.user) !== String(user._id))) {
      throw ApiError.forbidden('This conversation belongs to a different account.', 'CHAT_FORBIDDEN');
    }
    if (!conversation.user && user) conversation.user = user._id;
  } else {
    conversation = new ChatbotConversation({ user: user?._id || null, sessionId: randomSessionId() });
  }

  // Only signed-in users may continue a signed-in conversation.
  if (!conversation.user && user) conversation.user = user._id;

  const [platform, userContext] = await Promise.all([buildPlatformContext(), buildUserContext(user)]);

  let reply = '';
  let provider = 'demo';
  let isDemo = true;
  let suggestions = DEFAULT_SUGGESTIONS;

  if (getActiveAiProvider() === 'gemini') {
    try {
      const history = conversation.messages
        .slice(-10)
        .map((m) => `${m.role === 'user' ? 'Visitor' : 'Assistant'}: ${m.content}`)
        .join('\n');
      reply = await generateGeminiText({
        systemPrompt: buildGeminiSystemPrompt(platform, userContext),
        temperature: 0.35,
        maxOutputTokens: 650,
        parts: [
          {
            text: `Conversation so far:\n${history || '(new conversation)'}\n\nPage the visitor is on: ${pageContext || 'unknown'}\nVisitor's new message: ${text}`,
          },
        ],
      });
      reply = reply.trim().slice(0, 2200);
      provider = 'gemini';
      isDemo = false;
    } catch (err) {
      console.error('[ai:chat] Gemini failed, using offline guide instead:', err.message);
      reply = '';
    }
  }

  if (!reply) {
    const faq = answerFromFaq(text, { platform, userContext, pageContext });
    reply = faq.answer;
    suggestions = faq.suggestions;
    provider = 'demo';
    isDemo = true;
  }

  conversation.messages.push({ role: 'user', content: text, at: new Date() });
  conversation.messages.push({ role: 'assistant', content: reply, at: new Date(), provider });
  if (!conversation.title || conversation.title === 'New conversation') conversation.title = text.slice(0, 70);
  conversation.provider = provider;
  conversation.isDemo = isDemo;
  conversation.lastActivityAt = new Date();
  await conversation.save();

  const status = aiStatus();
  const notice = isDemo
    ? status.geminiConfigured
      ? 'The AI service is temporarily unavailable, so this reply came from the built-in WearAgain guide.'
      : "Offline guide: Gemini isn't configured, so this reply comes from WearAgain's built-in FAQ."
    : '';

  return {
    sessionId: conversation.sessionId,
    reply,
    provider,
    isDemo,
    notice,
    suggestions,
    messages: conversation.messages,
  };
}

/** Fetch a conversation for history restore (only the owner, or anyone holding a guest session id). */
export async function getConversation(sessionId, user) {
  const conversation = await ChatbotConversation.findOne({ sessionId });
  if (!conversation) throw ApiError.notFound('Conversation not found.');
  if (conversation.user && (!user || String(conversation.user) !== String(user._id))) {
    throw ApiError.forbidden('This conversation belongs to a different account.', 'CHAT_FORBIDDEN');
  }
  return conversation;
}

/** Start a fresh empty session (used by the "New chat" button). */
export function createSessionId() {
  return randomSessionId();
}
