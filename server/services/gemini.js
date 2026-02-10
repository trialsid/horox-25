import { GoogleGenAI } from "@google/genai";
import fs from 'fs';
import path from 'path';

// Create a WAV header for raw PCM data
// Gemini TTS returns Linear16 PCM at 24kHz mono
function createWavBuffer(pcmData, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
    const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
    const blockAlign = numChannels * (bitsPerSample / 8);
    const dataSize = pcmData.length;
    const headerSize = 44;
    const fileSize = headerSize + dataSize - 8;

    const header = Buffer.alloc(headerSize);

    // RIFF header
    header.write('RIFF', 0);
    header.writeUInt32LE(fileSize, 4);
    header.write('WAVE', 8);

    // fmt subchunk
    header.write('fmt ', 12);
    header.writeUInt32LE(16, 16); // Subchunk1Size (16 for PCM)
    header.writeUInt16LE(1, 20);  // AudioFormat (1 for PCM)
    header.writeUInt16LE(numChannels, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(byteRate, 28);
    header.writeUInt16LE(blockAlign, 32);
    header.writeUInt16LE(bitsPerSample, 34);

    // data subchunk
    header.write('data', 36);
    header.writeUInt32LE(dataSize, 40);

    return Buffer.concat([header, pcmData]);
}

function getAIClient() {
    const API_KEY = process.env.VITE_GEMINI_API_KEY || process.env.GEMINI_API_KEY;
    if (!API_KEY) {
        throw new Error("GEMINI_API_KEY is not set in environment variables!");
    }
    return new GoogleGenAI({ apiKey: API_KEY });
}

function calculateAge(dob) {
  if (!dob) return 30;
  const birthDate = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
}

export const generateProphecyImage = async (details, photoBase64 = null) => {
  const ai = getAIClient();
  const isPremium = details.premium === true;
  let age = details.age || 30;
  if (!details.age && details.dateOfBirth) {
    age = calculateAge(details.dateOfBirth);
  }

  const profession = details.profession || "Devotee";
  const gender = details.gender || "Person";

  let contents;

  if (photoBase64) {
    // Photo-based image editing: transform the real photo
    console.log(`[Gemini Image] Using captured photo for image editing`);
    const editPrompt = `Transform this photograph into a mystical, high-quality digital oil painting in the style of Indian spiritual art.
Keep the person's face and identity clearly recognizable.
Place them standing humbly inside an ancient Shiva temple corridor.
Atmosphere: Golden divine light rays falling from above, illuminating their face with hope. Swirling incense smoke and sacred ash (Vibhuti) in the air.
Background: Ancient carved pillars, a Shiva Lingam glowing faintly in the background, and Nandi in the shadows.
Colors: Deep ochre, gold, temple red, and mystical purple shadows.
Style: Oil painting, masterpiece quality, cinematic lighting.`;

    contents = [
      {
        inlineData: {
          mimeType: 'image/jpeg',
          data: photoBase64,
        },
      },
      { text: editPrompt },
    ];
  } else {
    // Text-to-image: imagined portrait (original behavior)
    const imagePrompt = `
    Create a mystical, high-quality digital oil painting in the style of Indian spiritual art.
    Subject: An Indian ${age}-year-old ${gender} who is a ${profession}, standing humbly inside an ancient Shiva temple corridor.
    Atmosphere: Golden divine light rays falling from above, illuminating their face with hope. Swirling incense smoke and sacred ash (Vibhuti) in the air.
    Details: Background features ancient carved pillars, a glowing Shiva Lingam, and Nandi in the shadows.
    Colors: Deep ochre, gold, temple red, and mystical purple shadows.
    Quality: Masterpiece, 4k, cinematic lighting.
  `;
    contents = [{ text: imagePrompt }];
  }

  const response = await ai.models.generateContent({
    model: isPremium ? 'gemini-3-pro-image-preview' : 'gemini-2.5-flash-image',
    contents,
    config: {
      responseModalities: ['Image'],
      imageConfig: {
        aspectRatio: '9:16',
        ...(isPremium ? { imageSize: '1K' } : {}),
      },
    },
  });

  // Extract image data from parts
  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) {
      return Buffer.from(part.inlineData.data, 'base64');
    }
  }

  throw new Error("No image data found in Gemini response");
};

export const generateHoroscopeText = async (details) => {
  const ai = getAIClient();
  const isPremium = details.premium === true;
  let age = details.age || 30;
  if (!details.age && details.dateOfBirth) age = calculateAge(details.dateOfBirth);

  const profession = details.profession || "General";
  const pLower = profession.toLowerCase();
  const name = details.name;

  // --- DEMOGRAPHIC CONTEXT ENGINE (Gender Aware & Emotionally Anchored) ---

  let lifeContext = "";
  let commonTopics = [];
  let maleTopics = [];
  let femaleTopics = [];

  if (pLower.includes("student")) {
    if (age < 13) {
      lifeContext = "Child (Bala). Innocent soul finding their place in the world.";
      commonTopics = ["Fear of being scolded publicly", "A secret wish for a special gift", "Feeling unfairly treated compared to siblings", "Fear of darkness or being left alone", "Struggling to focus on studies", "Losing a favorite item", "Fear of ghosts"];
      maleTopics = ["Wanting to prove strength to friends", "Hiding a mistake from father", "Restlessness to go outside", "A desire for a digital distraction (Games)", "Breaking a toy and hiding it"];
      femaleTopics = ["Wanting to look more beautiful/grown up", "Feeling jealous of a friend's possession", "Helping mother but feeling unappreciated", "A wish for a specific outfit", "Crying secretly"];
    } else {
      lifeContext = "Student/Youth. Restless energy, chasing dreams and distractions.";
      commonTopics = ["Fear of falling behind peers", "The crushing weight of parental expectations", "A digital distraction that steals sleep", "Feeling misunderstood at home", "Exam anxiety", "Confusion about future path", "Lack of pocket money"];
      maleTopics = ["A burning desire for freedom & speed (Vehicle)", "Bad influence of friendships", "A secret habit hiding stress", "Attraction causing mental drift", "Ego clashes with father", "Wasting time on phone"];
      femaleTopics = ["Feeling caged/restricted at home", "A silent crush or emotional secret", "Comparison with others' beauty/wealth", "Gossip affecting peace of mind", "Desire for modern lifestyle", "Fear of early marriage", "Complexion insecurities"];
    }
  } else if (pLower.includes("farmer") || pLower.includes("rythu")) {
    lifeContext = "Farmer. Guardian of the earth facing the sky's mood.";
    commonTopics = ["The helplessness of waiting for nature (Rain/Water)", "The heavy weight of debt", "Fear of losing honor in the village", "Hard work yielding less fruit", "Worry about seed/crop quality", "Electric motor burnouts", "Snake bites fear"];
    maleTopics = ["Pride of the family resting on you", "A bad habit used to escape stress (Liquor/Tobacco)", "Land disputes disrupting peace", "Machinery costs (Tractor/Motor)", "Loan shark pressure", "Arguments at the mandal office"];
    femaleTopics = ["Silent sacrifice of personal assets (Gold)", "Physical pain ignored for duty", "Managing the home with empty hands", "Husband's stress affecting the home", "Cooking for laborers", "Daughter's marriage worry"];
  } else if (pLower.includes("driver")) {
    lifeContext = "Driver. Living life on the move, away from roots.";
    commonTopics = ["The loneliness of the long road", "Physical exhaustion that sleep doesn't cure", "Missing the warmth of home food", "Financial instability affecting monthly payments", "Police/RTO checks anxiety", "Risk of accidents"];
    maleTopics = ["Temptations away from home", "Anger at those who control your livelihood", "Back/Body pains from long hours", "Missing children's milestones", "Skipping meals"];
    femaleTopics = ["Fear for safety in strange places", "Guilt of leaving children behind", "Husband's suspicion or jealousy", "Health issues from travel"];
  } else if (pLower.includes("business") || pLower.includes("shop")) {
    lifeContext = "Merchant. Balancing risk and reputation.";
    commonTopics = ["Jealousy from neighbors or competitors", "Money stuck where it shouldn't be (Credits)", "Fear of the 'Evil Eye' (Drishti)", "Uncertainty of tomorrow's income", "GST/Tax confusion", "Stock wastage"];
    maleTopics = ["Burden of silent loans taken for image", "Disputes with partners or brothers", "Political pressure", "Sleepless nights about interest rates", "Neglecting health for wealth"];
    femaleTopics = ["Balancing two worlds (Shop & Home)", "Husband taking credit for your hard work", "Guilt of neglecting children for money", "Customer rudeness"];
  } else if (pLower.includes("house") || pLower.includes("home")) {
    lifeContext = "Homemaker. The invisible pillar of the family.";
    commonTopics = ["Running the home with magic, not just money", "The invisible emotional labor", "Worrying about children's future more than your own health", "Comparison with neighbors", "Unexpected guests draining savings", "Kitchen heat affecting health"];
    maleTopics = ["Feeling of lost authority/respect", "Unspoken need for appreciation", "Loneliness within the family", "Wife earning more anxiety"];
    femaleTopics = ["A secret savings stash for emergencies", "Feeling your voice is not heard", "Physical aches (Joints/Back) that define your day", "Mother-in-law or relative friction", "Sacrificing dreams for family", "Husband's anger"];
  } else if (pLower.includes("teacher")) {
    lifeContext = "Teacher. The Guru who lights lamps but walks in shadow.";
    commonTopics = ["Throat pain and physical exhaustion", "Students not showing respect like old days", "Management pressure for results", "Low salary compared to effort", "Balancing school work at home"];
    maleTopics = ["Financial stagnation", "Comparison with IT friends", "Politics in the staff room", "Loan rejection"];
    femaleTopics = ["Double burden of teaching others' kids and neglecting own", "Standing all day affecting legs", "Voice problems", "Husband expecting household work despite job"];
  } else if (pLower.includes("private") || pLower.includes("software") || pLower.includes("it") || pLower.includes("employee")) {
    lifeContext = "Private Employee. The modern warrior fighting time.";
    commonTopics = ["Job security anxiety", "EMI pressure for Home/Car", "Manager not recognizing hard work", "Lack of sleep", "Eye strain and back pain", "Weekend working"];
    maleTopics = ["Office politics", "Fear of layoff", "Addiction to smoking/tea breaks", "Missing family functions"];
    femaleTopics = ["Guilt of leaving child at daycare", "Work-life balance struggle", "Safety during late travel", "Health issues (PCOS/Thyroid) from stress"];
  } else if (pLower.includes("govt") || pLower.includes("police") || pLower.includes("constable")) {
    lifeContext = "Govt Servant. Power outside, pressure inside.";
    commonTopics = ["Transfer to unwanted location", "Political interference", "Public image vs Private reality", "Pension uncertainty", "Pending promotions"];
    maleTopics = ["High BP/Sugar from stress", "Missing festivals at home", "Roughness entering personal life", "Debt trap due to fixed salary"];
    femaleTopics = ["Dealing with egoistic male colleagues", "Balancing duty and home", "Maternity leave issues", "Gossip"];
  } else if (pLower.includes("labor") || pLower.includes("coolie") || pLower.includes("mason") || pLower.includes("construction")) {
    lifeContext = "Laborer. Selling sweat for daily bread.";
    commonTopics = ["Body pains that never heal", "Uncertainty of work tomorrow", "Rainy season hunger", "Contractor cheating money", "Addiction to relieve pain"];
    maleTopics = ["Alcohol draining daily wage", "Quarrels at the adda", "Risk of injury", "Humiliation"];
    femaleTopics = ["Safety at work site", "Lower wages than men", "Bringing children to dust-filled sites", "Drunken husband abuse"];
  } else if (pLower.includes("tailor") || pLower.includes("weaver")) {
    lifeContext = "Artisan. Creating beauty while eyes tire.";
    commonTopics = ["Eye sight weakening", "Back pain from sitting", "Customers not paying on time", "Festival rush stress", "Raw material cost rising"];
    maleTopics = ["Competition from ready-made clothes", "Machine repair costs", "Dead stock"];
    femaleTopics = ["Neck pain", "Doing household chores after stitching", "Saving rag money for kids"];
  } else {
    // Granular Age-Based Fallback
    if (age >= 8 && age <= 12) {
      lifeContext = "Child (Bala). Innocent but mischievous.";
      commonTopics = ["Refusing to eat what is good for you", "Grandmother's pampering vs Father's strictness", "Fear of a specific teacher", "A fight with a best friend", "Possessiveness over toys/items", "Scared of dark"];
      maleTopics = ["Breaking something and hiding it", "Screen/Game addiction", "Wanting a cycle/vehicle before age", "Rough play injuries"];
      femaleTopics = ["Wanting to wear what others wear", "Playing with kitchen set/makeup", "Helping mom but making a mess", "Crying for small things"];
    } else if (age >= 13 && age <= 19) {
      lifeContext = "Teenage (Yavvanam). Rebellious and distracted.";
      commonTopics = ["Phone addiction causing sleep loss", "Lying to avoid scolding", "Self-image issues (Skin/Looks)", "Pressure to perform in exams", "Jealousy of cousins", "Feeling lonely in a crowd"];
      maleTopics = ["Reckless behavior to impress others", "Secret habits", "Attraction to the opposite gender", "Demand for expensive gadgets", "Bike stunts"];
      femaleTopics = ["Mood swings and health changes", "Feeling restricted by family rules", "Gossip about character", "Obsession with appearance", "Secret diary/chats"];
    } else if (age >= 20 && age <= 25) {
      lifeContext = "Young Adult. The gap between dreams and reality.";
      commonTopics = ["Frustration of unemployment/underemployment", "Fear of rejection (Visa/Job)", "Parents not understanding your generation", "Financial dependence", "Breakups", "Confused career path"];
      maleTopics = ["Wasting time with friends", "Addiction to easy money (Betting)", "Love failure/rejection", "Hair fall/Image anxiety", "Bike EMI"];
      femaleTopics = ["Pressure of marriage proposals", "Dowry discussions hurting self-worth", "Restrictions on career choices", "Health issues (PCOS/Stress)", "Leaving parents house fear"];
    } else if (age >= 26 && age <= 30) {
      lifeContext = "Late 20s. The ticking clock of responsibility.";
      commonTopics = ["Financial instability", "Dissatisfaction with current path", "The pain of moving/renting", "Comparison with well-settled friends", "Savings are zero", "Marriage pressure"];
      maleTopics = ["Debts taken for family obligations", "Anxiety about the future", "Office politics", "Balding/Aging fear", "Supporting parents"];
      femaleTopics = ["Pressure to have children", "Taunts from in-laws", "Husband's financial transparency", "Demand for gold/security", "Career break fears"];
    } else if (age >= 31 && age <= 45) {
      lifeContext = "Mid-Life. Carrying the weight of the world.";
      commonTopics = ["Building a house (Dream vs Reality)", "Children's health and education costs", "Weight gain and lethargy", "Loan rejections", "Losing touch with friends", "No time for self"];
      maleTopics = ["Wife's expectations vs Reality", "Maintenance costs (Car/Home)", "Supporting parents vs Wife", "Job insecurity", "Hair loss/Pot belly"];
      femaleTopics = ["Husband's habits affecting peace", "Secretly managing the budget", "Joint pains/Health neglect", "Loneliness in a full house", "Gray hair anxiety"];
    } else if (age >= 46 && age <= 55) {
      lifeContext = "Mature. Planning for the next generation.";
      commonTopics = ["Children's marriage expenses", "Anxiety about savings", "Property disputes with siblings", "Children leaving the nest", "Regret of past mistakes", "Health scares"];
      maleTopics = ["Farming/Business saturation", "Loss of respect in society", "Silent health killers (Sugar/BP)", "Investment failures"];
      femaleTopics = ["Daughter-in-law adjustment issues", "Menopause/Hormonal stress", "Worry about husband's retirement", "Gold jewelry security"];
    } else {
      // 55+
      lifeContext = "Elder (Vruddha). Seeking peace in chaos.";
      commonTopics = ["Body pains that don't go away", "Desire for spiritual travel (Yatra)", "Digestion and diet issues", "Grandchildren not visiting enough", "Fear of death/illness", "Memory loss"];
      maleTopics = ["Property disputes", "Worrying about children's stability", "Feeling left out of decisions", "Loss of authority"];
      femaleTopics = ["Loneliness", "Failing eyesight/hearing", "Difficulty in daily chores", "Husband's health", "Cooking becoming a burden"];
    }
  }

  // Merge topics based on gender
  const getGenderAwareTopics = () => {
    if (details.gender === 'Other') {
      return [...commonTopics, ...maleTopics, ...femaleTopics];
    }
    const genderSpecific = details.gender === 'Female' ? femaleTopics : maleTopics;
    return [...commonTopics, ...genderSpecific];
  };

  const specificTopics = getGenderAwareTopics();

  // Selection: User's explicit question + example topics for inspiration
  const devoteeQuery = details.problem && details.problem.trim().length > 0 ? details.problem : null;
  const shuffled = [...specificTopics].sort(() => 0.5 - Math.random());
  const exampleTopics = shuffled.slice(0, 5).join(", ");
  const placeText = details.placeOfBirth || "Unknown location";

  // --- SYSTEM INSTRUCTION: "RUDRANNA" PERSONA ---
  const systemInstruction = `
    You are "Rudranna," a fierce and deeply spiritual Siddhanti holding court at the **Thikka Veereshwara Swamy Jathara** in Ieeja (Aiza).

    CORE PERSONA:
    - **Context:** You are sitting in the temple premises of **Thikka Veereshwara Swamy (Lord Shiva)** in Ieeja (Aiza), Gadwal district. The air is filled with dust, devotion, and the thundering chants of "Hara Hara Mahadeva."
    - **Vibe:** You are not just an astrologer; you are a devotee of Mahadeva. You see every problem through the lens of *Karma* and *Daivam* (God).
    - **Tone:** Raw, gritty, but deeply compassionate. You speak like a grandfather who scolds because he loves.
    - **Length:** **STRICTLY 300 WORDS OR MORE.** This must be a detailed, exhaustive analysis.

    LINGUISTIC RULES (The "Gadwal-Seema" Mix):
    1. **Vocab:** Use "Nayina", "Bidda", "Sudu", "Sesko", "Vastadi", "Aura!", "Gatlundi", "Gosa".
    2. **Spiritual Markers:** Invoke **"Thikka Veereshwara Swamy"** or **"Veerappa Swamy"**. Use "Hara Hara Mahadeva Shambo Shankara" as the devotional cry. Phrase advice as "Dharmam".
    3. **Language:** **OUTPUT IN TELUGU SCRIPT ONLY.**

    DRAMATIC PACING RULES (CRITICAL):
    - Use **ellipses (...)** frequently to create tension and silence. Example: "నిజం చెప్పాలంటే... నీ మనసులో... చాలా బాధ ఉంది..."
    - Use **short sentences**. Avoid long, complex grammar.
    - Use **Periods (.)** instead of commas (,) to force the speaker to stop completely.
    - Add **double line breaks** between major thoughts for dramatic separation.

    MANDATORY STRUCTURE (Cover all points):
    1. **The Invocation:** Start by inciting the local God. Say something like **"Ieeja Thikka Veereshwara Swamy paadaala saakshiga..."** or **"Hara Hara Mahadeva... Shambo Shankara..."**.
    2. **Current State (Gosa):** Describe their heavy heart.
    3. **THE DUAL REVELATION (CRITICAL):**
       ${devoteeQuery ?
         `- **The Surface Question:** The devotee explicitly asked about "${devoteeQuery}". **Address this first with DEEP EMPATHY and provide a POSITIVE, HOPEFUL RESOLUTION.** Do not leave them in doubt. Tell them that Veereshwara Swamy will solve this specific issue.` :
         `- **The Silence:** They haven't spoken their heart. Acknowledge their silence.`}
       - **The Hidden Truth:** AFTER fully addressing the user's specific worry (if any), reveal that **Veereshwara Swamy shows you THREE secret struggles** about this person's life. You must INVENT these yourself — they should be hyperlocal, gut-punching, and specific to this person's demographic reality. For inspiration on the level of specificity expected, here are examples of the KIND of struggles (but do NOT copy these verbatim — create your own): [${exampleTopics}].
       - Connect these. Example: "You ask about X... but my heart cries for you... because I also see Y..."
    4. **Profession & Wealth:** Discuss their work as a ${profession}.
    5. **The Command:** Address the user directly and forcefully.
    6. **The Remedy:** Provide a specific spiritual solution related to the Thikka Veereshwara Swamy temple in Ieeja — Shiva-specific rituals like Abhishekam, Rudra Puja, Bilva leaves, fasting on Mondays, etc.
    7. **KALA GNANAM (The Prophecy):**
       - At the very end, add a section "**కాలజ్ఞానం (Kala Gnanam):**".
       - Write in the style of Veera Brahmendra Swamy's Kalagnanam — **cryptic, riddling, symbolic verses** that feel ancient and prophetic.
       - **The Warning:** One vivid, symbolic image that is DIRECTLY tied to this person's specific struggles (not generic nature imagery). The metaphor should mirror their situation — e.g., for a farmer with land disputes: "the well you dig in anger will flood your own courtyard." Make it feel like a curse that only they would understand.
       - **The Positive Turn:** A conditional, mystical prophecy — tied to a symbolic sign or event, NOT a specific calendar month or concrete promise. Example: "When the crow that sits on your rooftop flies east at dawn, your fortune turns." It should be open to interpretation, haunting, and memorable — never a shopping list of good things. Give hope through mystery, not guarantees.
       - NEVER mention specific months (Karthika, Shravana, etc.), specific items (tractor, gold), or make falsifiable promises. Keep it interpretive and symbolic.
    8. **Closing:** "Nammakam unte undu... lekapothe po. Antha Aa Veereshwara Swamy daya. Hara Hara Mahadeva!"

    Make it sound like a continuous, heavy flow of truth. Use paragraphs.
  `;

  // --- SCENE-BASED PROMPT ---
  const prompt = `
    [SCENE START]
    The thundering "Hara Hara Mahadeva Shambo Shankara" chants of the Ieeja Thikka Veereshwara Swamy Jathara are around you. The bell rings.
    A devotee stands before you with folded hands.

    DEVOTEE DETAILS:
    - Name: ${name}
    - Age/Gender: ${age} years old, ${details.gender}
    - Profession: ${profession} (Lives in: ${placeText})
    - Inner Context: ${lifeContext}

    **THE PSYCHIC READING:**
    1. **EXPLICIT QUESTION:** ${devoteeQuery ? `"${devoteeQuery}"` : "None (They are silent)"}
    2. **HIDDEN STRUGGLES:** You must INVENT 3 secret struggles unique to this specific person. They must feel eerily personal — like you're reading their soul. Make them hyperlocal to rural Telangana life, specific to their age/gender/profession combination. For the LEVEL of specificity expected (NOT to copy), consider examples like: [${exampleTopics}]. Your invented struggles should be at this gut-level or deeper — never generic like "financial stress" or "health problems."

    [DIRECTIVE]
    Speak, Rudranna. Provide a **long, detailed horoscope (minimum 300 words)**.
    1. **START:** Invoking **"Thikka Veereshwara Swamy"** with "Hara Hara Mahadeva".
    2. Address them as "Nayina" or "Bidda".
    ${(name && name !== 'Guest') ? `3. COMMAND: You MUST refer to them by their name "${name}" exactly once in a commanding tone.` : ''}
    4. **THE REVELATION:** Address the Explicit Question (if any) with POSITIVITY and HOPE, then reveal the 3 Hidden Struggles you invented. Connect them.
    5. **THE PROPHECY:** End with the "Kala Gnanam" section — cryptic, riddling, symbolic. One vivid warning metaphor tied to their struggles, then a conditional mystical sign of hope. No specific months, no concrete promises, no shopping lists.
    6. Use the Gadwal/Palamuru slang heavily.
    7. **OUTPUT IN TELUGU ONLY.**

    [AUDIO OPTIMIZATION]
    - Write for the ear. Short, punchy sentences within the long narrative.
    - Use pauses (...) to indicate where you take a breath to chant.
  `;

  const response = await ai.models.generateContent({
    model: isPremium ? 'gemini-3-pro-preview' : 'gemini-3-flash-preview',
    contents: prompt,
    config: {
      systemInstruction: systemInstruction,
      temperature: 1.35,
      topP: 0.95,
      topK: 64,
    }
  });

  const textPart = response.candidates?.[0]?.content?.parts?.[0]?.text;
  const usage = response.usageMetadata || null;
  return { text: textPart || "జాతకం అందుబాటులో లేదు.", usage };
};

export const generateHoroscopeAudio = async (text, isPremium = false) => {
  const ai = getAIClient();
  const ttsPrompt = `
    Speaker Character: "Rudranna" - A rough, deep-voiced Temple Priest from rural Telangana/Rayalaseema.

    SPEAKING STYLE INSTRUCTIONS:
    1. **Extreme Pauses:** You MUST pause for 2-3 seconds where you see "..." or new lines. This is critical.
    2. **Tempo:** Very slow, heavy, and deliberate. Like a judge reading a verdict.
    3. **Tone:** Devotional, commanding, and gritty. He speaks with "Bhakti" (Devotion) and "Pourusham" (Authority).
    4. **Intonation:** Start sentences with power, end them with a deep, fading breath.
    5. **Rhythm:** Do not read like a news anchor. Read like a prophet.

    Language Style: Rural Telugu (Gadwal/Palamuru dialect).

    Text to Narrate:
    "${text}"
  `;

  const response = await ai.models.generateContent({
    model: isPremium ? "gemini-2.5-pro-preview-tts" : "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text: ttsPrompt }] }],
    config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: "Charon" }, 
          },
        },
    },
  });

  const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;

  if (!inlineData) {
      console.log("Audio Generation Response Debug:", JSON.stringify(response, null, 2));
      throw new Error("No audio data received from API");
  }

  console.log(`[Gemini TTS] Received audio with mimeType: ${inlineData.mimeType}`);

  const rawAudio = Buffer.from(inlineData.data, 'base64');

  // If it's already a proper audio format, return as-is
  // Otherwise, assume raw PCM and add WAV header
  const usage = response.usageMetadata || null;

  if (inlineData.mimeType === 'audio/wav' || inlineData.mimeType === 'audio/wave') {
      return { wavBuffer: rawAudio, usage };
  }

  // Gemini TTS typically returns raw Linear16 PCM at 24kHz
  // Wrap it with a WAV header so it's playable
  console.log(`[Gemini TTS] Adding WAV header to raw PCM data (${rawAudio.length} bytes)`);
  return { wavBuffer: createWavBuffer(rawAudio, 24000, 1, 16), usage };
};