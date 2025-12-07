import { GoogleGenAI, Modality } from "@google/genai";
import { UserDetails } from "../types";

// Helper to decode base64
function decode(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

// Helper to decode audio data using AudioContext
async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

// --- SOUND EFFECTS HELPERS ---

function createBellBuffer(ctx: AudioContext, sampleRate: number): AudioBuffer {
  // Made duration longer for a deeper spiritual resonance
  const duration = 7.0; 
  const frameCount = sampleRate * duration;
  const buffer = ctx.createBuffer(1, frameCount, sampleRate);
  const data = buffer.getChannelData(0);

  // Deep Temple Bell (Lower pitch ~180Hz for Garbha Gudi feel)
  const baseFreq = 180.0; 
  const partials = [
    { ratio: 0.5, amp: 0.5, decay: 4.0 }, // Sub-harmonic (Hum)
    { ratio: 1.0, amp: 1.0, decay: 3.0 }, // Fundamental
    { ratio: 1.4, amp: 0.8, decay: 2.5 }, // Minor 3rdish (Sad/Spiritual)
    { ratio: 2.0, amp: 0.4, decay: 4.0 }, 
    { ratio: 3.5, amp: 0.2, decay: 1.0 }, 
    { ratio: 6.1, amp: 0.1, decay: 0.5 }  
  ];

  for (let i = 0; i < frameCount; i++) {
    const t = i / sampleRate;
    let sample = 0;
    
    // Add partials
    for (const p of partials) {
       sample += Math.sin(2 * Math.PI * baseFreq * p.ratio * t) * Math.exp(-t * p.decay) * p.amp;
    }
    
    // Initial Strike Impact (heavier thud)
    if (t < 0.05) {
        sample += (Math.random() * 2 - 1) * 0.5 * Math.exp(-t * 20);
    }

    // Soft Clip / Limit
    data[i] = Math.tanh(sample * 1.5) * 0.6; 
  }
  
  return buffer;
}

function createSilenceBuffer(ctx: AudioContext, duration: number, sampleRate: number): AudioBuffer {
  return ctx.createBuffer(1, sampleRate * duration, sampleRate);
}

function concatenateBuffers(ctx: AudioContext, buffers: AudioBuffer[], sampleRate: number): AudioBuffer {
  const totalLength = buffers.reduce((acc, b) => acc + b.length, 0);
  const result = ctx.createBuffer(1, totalLength, sampleRate);
  const data = result.getChannelData(0);
  
  let offset = 0;
  for (const b of buffers) {
    data.set(b.getChannelData(0), offset);
    offset += b.length;
  }
  return result;
}

// ---------------------------

function calculateAge(dob: string): number {
  const birthDate = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
}

export const generateProphecyImage = async (details: UserDetails): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  let age = details.age || 30;
  if (!details.age && details.dateOfBirth) {
    age = calculateAge(details.dateOfBirth);
  }

  const profession = details.profession || "Devotee";
  const gender = details.gender || "Person";
  const problem = details.problem ? `praying about ${details.problem}` : "seeking peace";

  // Construct a visual prompt
  const imagePrompt = `
    A mystical, high-quality digital oil painting in the style of Indian spiritual art (reminiscent of Bapu or Raja Ravi Varma but modern).
    Subject: An Indian ${age}-year-old ${gender} who is a ${profession}, standing humbly inside an ancient stone temple corridor.
    Atmosphere: Golden divine light rays falling from above, illuminating their face with hope. Swirling incense smoke.
    Details: The person looks peaceful and relieved. Background features ancient carved pillars and a faint outline of a deity (Lord Venkateswara style) in the shadows.
    Colors: Deep ochre, gold, temple red, and mystical purple shadows.
    Aspect Ratio: 1:1.
    Quality: Masterpiece, 4k, cinematic lighting.
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: {
      parts: [
        { text: imagePrompt }
      ]
    }
  });

  // Extract base64 image
  let base64Image = null;
  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) {
      base64Image = part.inlineData.data;
      break;
    }
  }

  if (base64Image) {
    return `data:image/png;base64,${base64Image}`;
  } else {
    throw new Error("Failed to generate prophecy image");
  }
};

export const generateHoroscopeText = async (details: UserDetails): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  // Use explicit age if available (Quick Mode), otherwise calculate from DOB
  let age: number;
  if (details.age !== undefined) {
    age = details.age;
  } else if (details.dateOfBirth) {
    age = calculateAge(details.dateOfBirth);
  } else {
    age = 30; // Fallback default
  }
  
  const profession = details.profession || "General";
  const pLower = profession.toLowerCase();
  const name = details.name;

  // --- DEMOGRAPHIC CONTEXT ENGINE (Gender Aware & Emotionally Anchored) ---
  
  let lifeContext = "";
  let commonTopics: string[] = [];
  let maleTopics: string[] = [];
  let femaleTopics: string[] = [];

  // Check specific professions first
  if (pLower.includes("student")) {
    if (age < 13) {
      // Child (Bala)
      lifeContext = "Child (Bala). Innocent soul finding their place in the world.";
      commonTopics = ["Fear of being scolded publicly", "A secret wish for a special gift", "Feeling unfairly treated compared to siblings", "Fear of darkness or being left alone", "Struggling to focus on studies", "Losing a favorite item", "Fear of ghosts"];
      maleTopics = ["Wanting to prove strength to friends", "Hiding a mistake from father", "Restlessness to go outside", "A desire for a digital distraction (Games)", "Breaking a toy and hiding it"];
      femaleTopics = ["Wanting to look more beautiful/grown up", "Feeling jealous of a friend's possession", "Helping mother but feeling unappreciated", "A wish for a specific outfit", "Crying secretly"];
    } else {
      // Teen/Youth (13+)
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
    maleTopics = ["Feeling of lost authority/respect", "Unspoken need for appreciation", "Loneliness within the family", "Wife earning more anxiety"]; // House husband context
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
    // Granular Age-Based Fallback (Emotional Anchors)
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

  // Helper to merge topics based on gender
  const getGenderAwareTopics = () => {
    if (details.gender === 'Other') {
      return [...commonTopics, ...maleTopics, ...femaleTopics];
    }
    const genderSpecific = details.gender === 'Female' ? femaleTopics : maleTopics;
    return [...commonTopics, ...genderSpecific];
  };

  // Generate the final list
  const specificTopics = getGenderAwareTopics();

  // --- SELECTION LOGIC ---
  // 1. User Explicit Question
  const devoteeQuery = details.problem && details.problem.trim().length > 0 ? details.problem : null;

  // 2. Hidden Struggles (Randomly select 3 unique topics)
  // Fisher-Yates shuffle approximation for simple arrays
  const shuffled = [...specificTopics].sort(() => 0.5 - Math.random());
  // Pick top 3 instead of 2
  const hiddenStruggles = shuffled.slice(0, 3);
  const hiddenStruggleText = hiddenStruggles.join(", ");

  const placeText = details.placeOfBirth ? details.placeOfBirth : "Unknown location";

  // --- IMPROVED SYSTEM INSTRUCTION: "ALAMPUR RUDRANNA" PERSONA ---
  const systemInstruction = `
    You are "Rudranna," a fierce and deeply spiritual Siddhanti holding court at the **Maldakal Thimmappa Swamy Jathara**.
    
    CORE PERSONA:
    - **Context:** You are sitting in the temple premises of **Maldakal Thimmappa (Lord Venkateswara)** in Gadwal district. The air is filled with dust, devotion, and the sound of bells.
    - **Vibe:** You are not just an astrologer; you are a devotee. You see every problem through the lens of *Karma* and *Daivam* (God).
    - **Tone:** Raw, gritty, but deeply compassionate. You speak like a grandfather who scolds because he loves.
    - **Length:** **STRICTLY 300 WORDS OR MORE.** This must be a detailed, exhaustive analysis.

    LINGUISTIC RULES (The "Gadwal-Seema" Mix):
    1. **Vocab:** Use "Nayina", "Bidda", "Sudu", "Sesko", "Vastadi", "Aura!", "Gatlundi", "Gosa".
    2. **Spiritual Markers:** Invoke **"Maldakal Thimmappa"**. Phrase advice as "Dharmam".
    3. **Language:** **OUTPUT IN TELUGU SCRIPT ONLY.**

    DRAMATIC PACING RULES (CRITICAL):
    - Use **ellipses (...)** frequently to create tension and silence. Example: "నిజం చెప్పాలంటే... నీ మనసులో... చాలా బాధ ఉంది..."
    - Use **short sentences**. Avoid long, complex grammar.
    - Use **Periods (.)** instead of commas (,) to force the speaker to stop completely.
    - Add **double line breaks** between major thoughts for dramatic separation.

    MANDATORY STRUCTURE (Cover all points):
    1. **The Invocation:** Start by inciting the local God. Say something like **"Maldakal Thimmappa Swamy paadaala saakshiga..."**.
    2. **Current State (Gosa):** Describe their heavy heart.
    3. **THE DUAL REVELATION (CRITICAL):**
       ${devoteeQuery ? 
         `- **The Surface Question:** The devotee explicitly asked about "${devoteeQuery}". **Address this first with DEEP EMPATHY and provide a POSITIVE, HOPEFUL RESOLUTION.** Do not leave them in doubt. Tell them that Thimmappa will solve this specific issue.` : 
         `- **The Silence:** They haven't spoken their heart. Acknowledge their silence.`}
       - **The Hidden Truth:** AFTER fully addressing the user's specific worry (if any), reveal that **Thimmappa shows you THREE secret struggles**: "${hiddenStruggleText}".
       - Connect these. Example: "You ask about X... but my heart cries for you... because I also see Y..."
    4. **Profession & Wealth:** Discuss their work as a ${profession}.
    5. **The Command:** Address the user directly and forcefully.
    6. **The Remedy:** Provide a specific spiritual solution related to the Maldakal temple.
    7. **KALA GNANAM (The Prophecy):** 
       - At the very end, add a section "**కాలజ్ఞానం (Kala Gnanam):**".
       - **Part 1 - The Warning:** Use wild, beautiful imagery (Nature, Animals) to predict a consequence if they don't change.
       - **Part 2 - The Positive Turn:** Give a concrete positive prediction for the near future (a specific month or event) where their struggle will bear fruit. Give them hope.
    8. **Closing:** "Nammakam unte undu... lekapothe po. Antha Aa Thimmappa daya."

    Make it sound like a continuous, heavy flow of truth. Use paragraphs.
  `;

  // --- SCENE-BASED PROMPT ---
  const prompt = `
    [SCENE START]
    The loud "Govinda Govinda" chants of the Maldakal Jathara are around you. The bell rings.
    A devotee stands before you with folded hands.
    
    DEVOTEE DETAILS:
    - Name: ${name}
    - Age/Gender: ${age} years old, ${details.gender}
    - Profession: ${profession} (Lives in: ${placeText})
    - Inner Context: ${lifeContext}
    
    **THE PSYCHIC READING:**
    1. **EXPLICIT QUESTION:** ${devoteeQuery ? `"${devoteeQuery}"` : "None (They are silent)"}
    2. **HIDDEN STRUGGLES (You must reveal these 3):** "${hiddenStruggleText}"

    [DIRECTIVE]
    Speak, Rudranna. Provide a **long, detailed horoscope (minimum 300 words)**.
    1. **START:** Invoking **"Maldakal Thimmappa Swamy"**.
    2. Address them as "Nayina" or "Bidda".
    ${(name && name !== 'Guest') ? `3. COMMAND: You MUST refer to them by their name "${name}" exactly once in a commanding tone.` : ''}
    4. **THE REVELATION:** Address the Explicit Question (if any) with POSITIVITY and HOPE, then reveal the 3 Hidden Struggles. Connect them.
    5. **THE PROPHECY:** End with the "Kala Gnanam" section containing a warning AND a positive prediction.
    6. Use the Gadwal/Palamuru slang heavily.
    7. **OUTPUT IN TELUGU ONLY.**
    
    [AUDIO OPTIMIZATION]
    - Write for the ear. Short, punchy sentences within the long narrative.
    - Use pauses (...) to indicate where you take a breath to chant.
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-3-pro-preview',
    contents: prompt,
    config: {
      systemInstruction: systemInstruction,
      temperature: 1.35, // High creativity for long flow
      topP: 0.95,
      topK: 64,
    }
  });

  return response.text || "జాతకం అందుబాటులో లేదు. దయచేసి మళ్ళీ ప్రయత్నించండి.";
};

export const generateHoroscopeAudio = async (text: string, gender: string, audioContext: AudioContext): Promise<AudioBuffer> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  // Logic: Male User -> Female Voice (Kore) - often deities speak through opposite gender in folklore, 
  // or we stick to Male (Charon) for the Priest persona. 
  // Let's use Charon (Male) for the Priest persona regardless of user gender to maintain the "Rudranna" character.
  const voiceName = 'Charon';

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
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text: ttsPrompt }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: voiceName }, 
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  
  if (!base64Audio) {
    throw new Error("No audio data received from API");
  }

  // Gemini TTS Sample Rate
  const TTS_SAMPLE_RATE = 24000;

  // 1. Decode TTS Audio
  const ttsBuffer = await decodeAudioData(
    decode(base64Audio),
    audioContext,
    TTS_SAMPLE_RATE, 
    1,
  );

  // 2. Generate Temple Bell Sound (matches TTS sample rate)
  const bellBuffer = createBellBuffer(audioContext, TTS_SAMPLE_RATE);

  // 3. Generate Silence (1.5 seconds gap for effect)
  const silenceBuffer = createSilenceBuffer(audioContext, 1.5, TTS_SAMPLE_RATE);

  // 4. Concatenate: Bell -> Silence -> Speech
  const combinedBuffer = concatenateBuffers(
    audioContext, 
    [bellBuffer, silenceBuffer, ttsBuffer], 
    TTS_SAMPLE_RATE
  );

  return combinedBuffer;
};