export interface LanguageEntry {
  id: number;
  code: string;
  name: string;
  phrase: string;
  fontFamily: string;
  rtl?: boolean;
}

const SERIF = '"Noto Serif", "Cormorant Garamond", Georgia, serif';
const SANS = '"Noto Sans", "Inter", system-ui, sans-serif';

export const LANGUAGES: LanguageEntry[] = [
  { id: 1, code: "en", name: "English", phrase: "I Love You", fontFamily: SERIF },
  { id: 2, code: "hi", name: "Hindi", phrase: "मैं तुमसे प्यार करता हूँ", fontFamily: '"Noto Sans Devanagari", "Nirmala UI", sans-serif' },
  { id: 3, code: "bn", name: "Bengali", phrase: "আমি তোমাকে ভালোবাসি", fontFamily: '"Noto Sans Bengali", "Vrinda", sans-serif' },
  { id: 4, code: "ko", name: "Korean", phrase: "사랑해", fontFamily: '"Noto Sans KR", "Malgun Gothic", sans-serif' },
  { id: 5, code: "ja", name: "Japanese", phrase: "愛してる", fontFamily: '"Noto Sans JP", "Meiryo", sans-serif' },
  { id: 6, code: "zh-CN", name: "Chinese (Simplified)", phrase: "我爱你", fontFamily: '"Noto Sans SC", "Microsoft YaHei", sans-serif' },
  { id: 7, code: "es", name: "Spanish", phrase: "Te amo", fontFamily: SERIF },
  { id: 8, code: "fr", name: "French", phrase: "Je t'aime", fontFamily: SERIF },
  { id: 9, code: "de", name: "German", phrase: "Ich liebe dich", fontFamily: SERIF },
  { id: 10, code: "it", name: "Italian", phrase: "Ti amo", fontFamily: SERIF },
  { id: 11, code: "pt", name: "Portuguese", phrase: "Eu te amo", fontFamily: SERIF },
  { id: 12, code: "ru", name: "Russian", phrase: "Я люблю тебя", fontFamily: SERIF },
  { id: 13, code: "ar", name: "Arabic", phrase: "أحبك", fontFamily: '"Noto Sans Arabic", "Segoe UI", sans-serif', rtl: true },
  { id: 14, code: "ur", name: "Urdu", phrase: "میں تم سے محبت کرتا ہوں", fontFamily: '"Noto Sans Arabic", "Segoe UI", sans-serif', rtl: true },
  { id: 15, code: "fa", name: "Persian", phrase: "دوستت دارم", fontFamily: '"Noto Sans Arabic", "Segoe UI", sans-serif', rtl: true },
  { id: 16, code: "iw", name: "Hebrew", phrase: "אני אוהב אותך", fontFamily: '"Noto Sans Hebrew", "Segoe UI", sans-serif', rtl: true },
  { id: 17, code: "tr", name: "Turkish", phrase: "Seni seviyorum", fontFamily: SANS },
  { id: 18, code: "el", name: "Greek", phrase: "Σ' αγαπώ", fontFamily: SERIF },
  { id: 19, code: "nl", name: "Dutch", phrase: "Ik hou van jou", fontFamily: SERIF },
  { id: 20, code: "pl", name: "Polish", phrase: "Kocham cię", fontFamily: SERIF },
  { id: 21, code: "cs", name: "Czech", phrase: "Miluji tě", fontFamily: SERIF },
  { id: 22, code: "ro", name: "Romanian", phrase: "Te iubesc", fontFamily: SERIF },
  { id: 23, code: "sv", name: "Swedish", phrase: "Jag älskar dig", fontFamily: SERIF },
  { id: 24, code: "no", name: "Norwegian", phrase: "Jeg elsker deg", fontFamily: SERIF },
  { id: 25, code: "da", name: "Danish", phrase: "Jeg elsker dig", fontFamily: SERIF },
  { id: 26, code: "fi", name: "Finnish", phrase: "Minä rakastan sinua", fontFamily: SANS },
  { id: 27, code: "is", name: "Icelandic", phrase: "Ég elska þig", fontFamily: SERIF },
  { id: 28, code: "ga", name: "Irish", phrase: "Tá grá agam duit", fontFamily: SERIF },
  { id: 29, code: "gd", name: "Scottish Gaelic", phrase: "Tha gaol agam ort", fontFamily: SERIF },
  { id: 30, code: "cy", name: "Welsh", phrase: "Rwy'n dy garu di", fontFamily: SERIF },
  { id: 31, code: "ca", name: "Catalan", phrase: "T'estimo", fontFamily: SERIF },
  { id: 32, code: "eu", name: "Basque", phrase: "Maite zaitut", fontFamily: SANS },
  { id: 33, code: "eo", name: "Esperanto", phrase: "Mi amas vin", fontFamily: SERIF },
  { id: 34, code: "sa", name: "Sanskrit", phrase: "अहं त्वयि स्निह्यामि", fontFamily: '"Noto Sans Devanagari", "Nirmala UI", sans-serif' },
  { id: 35, code: "ne", name: "Nepali", phrase: "म तिमीलाई माया गर्छु", fontFamily: '"Noto Sans Devanagari", "Nirmala UI", sans-serif' },
  { id: 36, code: "ta", name: "Tamil", phrase: "நான் உன்னை காதலிக்கிறேன்", fontFamily: '"Noto Sans Tamil", "Nirmala UI", sans-serif' },
  { id: 37, code: "te", name: "Telugu", phrase: "నేను నిన్ను ప్రేమిస్తున్నాను", fontFamily: '"Noto Sans Telugu", "Nirmala UI", sans-serif' },
  { id: 38, code: "ml", name: "Malayalam", phrase: "ഞാൻ നിന്നെ സ്നേഹിക്കുന്നു", fontFamily: '"Noto Sans Malayalam", "Nirmala UI", sans-serif' },
  { id: 39, code: "kn", name: "Kannada", phrase: "ನಾನು ನಿನ್ನನ್ನು ಪ್ರೀತಿಸುತ್ತೇನೆ", fontFamily: '"Noto Sans Kannada", "Nirmala UI", sans-serif' },
  { id: 40, code: "or", name: "Odia", phrase: "ମୁଁ ତୁମକୁ ଭଲ ପାଏ", fontFamily: '"Noto Sans Oriya", "Nirmala UI", sans-serif' },
  { id: 41, code: "pa", name: "Punjabi", phrase: "ਮੈਂ ਤੈਨੂੰ ਪਿਆਰ ਕਰਦਾ ਹਾਂ", fontFamily: '"Noto Sans Gurmukhi", "Raavi", sans-serif' },
  { id: 42, code: "gu", name: "Gujarati", phrase: "હું તને પ્રેમ કરું છું", fontFamily: '"Noto Sans Gujarati", "Shruti", sans-serif' },
  { id: 43, code: "ka", name: "Georgian", phrase: "მიყვარხარ", fontFamily: '"Noto Sans Georgian", "Sylfaen", sans-serif' },
  { id: 44, code: "hy", name: "Armenian", phrase: "Ես քեզ սիրում եմ", fontFamily: '"Noto Sans Armenian", "Sylfaen", sans-serif' },
  { id: 45, code: "am", name: "Amharic", phrase: "አፈቅርሃለሁ", fontFamily: '"Noto Sans Ethiopic", "Nyala", sans-serif' },
  { id: 46, code: "th", name: "Thai", phrase: "ฉันรักคุณ", fontFamily: '"Noto Sans Thai", "Leelawadee UI", sans-serif' },
  { id: 47, code: "vi", name: "Vietnamese", phrase: "Anh yêu em", fontFamily: SANS },
  { id: 48, code: "id", name: "Indonesian", phrase: "Aku cinta kamu", fontFamily: SANS },
  { id: 49, code: "ms", name: "Malay", phrase: "Saya cintakan awak", fontFamily: SANS },
  { id: 50, code: "tl", name: "Filipino", phrase: "Mahal kita", fontFamily: SANS },
  { id: 51, code: "su", name: "Sundanese", phrase: "Abdi bogoh ka anjeun", fontFamily: SANS },
  { id: 52, code: "ceb", name: "Cebuano", phrase: "Gihigugma tika", fontFamily: SANS },
  { id: 53, code: "sw", name: "Swahili", phrase: "Nakupenda", fontFamily: SERIF },
  { id: 54, code: "zu", name: "Zulu", phrase: "Ngiyakuthanda", fontFamily: SANS },
  { id: 55, code: "uk", name: "Ukrainian", phrase: "Я тебе кохаю", fontFamily: SERIF },
  { id: 56, code: "bg", name: "Bulgarian", phrase: "Обичам те", fontFamily: SERIF },
  { id: 57, code: "sr", name: "Serbian", phrase: "Волим те", fontFamily: SERIF },
  { id: 58, code: "hr", name: "Croatian", phrase: "Volim te", fontFamily: SERIF },
  { id: 59, code: "uz", name: "Uzbek", phrase: "Men seni sevaman", fontFamily: SANS },
  { id: 60, code: "kk", name: "Kazakh", phrase: "Мен сені жақсы көремін", fontFamily: SANS },
  { id: 61, code: "km", name: "Khmer", phrase: "ខ្ញុំស្រឡាញ់អ្នក", fontFamily: '"Noto Sans Khmer", "Leelawadee UI", sans-serif' },
  { id: 62, code: "lo", name: "Lao", phrase: "ຂ້ອຍຮັກເຈົ້າ", fontFamily: '"Noto Sans Lao", "Leelawadee UI", sans-serif' },
  { id: 63, code: "my", name: "Burmese", phrase: "မင်းကိုချစ်တယ်", fontFamily: '"Noto Sans Myanmar", "Myanmar Text", sans-serif' },
  { id: 64, code: "haw", name: "Hawaiian", phrase: "Aloha au iā ʻoe", fontFamily: SERIF },
  { id: 65, code: "mi", name: "Maori", phrase: "Kei te aroha au ki a koe", fontFamily: SERIF },
  { id: 66, code: "sm", name: "Samoan", phrase: "Ou te alofa ia te oe", fontFamily: SANS },
  { id: 67, code: "to", name: "Tongan", phrase: "Oku ou ofa atu", fontFamily: SANS },
  { id: 68, code: "gn", name: "Guarani", phrase: "Rohayhu", fontFamily: SANS },
  { id: 69, code: "qu", name: "Quechua", phrase: "Kuyayki", fontFamily: SANS },
  { id: 70, code: "ht", name: "Haitian Creole", phrase: "Mwen renmen ou", fontFamily: SANS },
  { id: 71, code: "zh-TW", name: "Chinese (Traditional)", phrase: "我愛你", fontFamily: '"Noto Sans TC", "Microsoft JhengHei", sans-serif' },
  { id: 72, code: "yue", name: "Cantonese", phrase: "我鍾意你", fontFamily: '"Noto Sans TC", "Microsoft JhengHei", sans-serif' },
  { id: 73, code: "mr", name: "Marathi", phrase: "मी तुझ्यावर प्रेम करतो", fontFamily: '"Noto Sans Devanagari", "Nirmala UI", sans-serif' },
  { id: 74, code: "as", name: "Assamese", phrase: "মই তোমাক ভাল পাওঁ", fontFamily: '"Noto Sans Bengali", "Vrinda", sans-serif' },
  { id: 75, code: "si", name: "Sinhala", phrase: "මම ඔයාට ආදරෙයි", fontFamily: '"Noto Sans Sinhala", "Nirmala UI", sans-serif' },
  { id: 76, code: "ps", name: "Pashto", phrase: "زه تا سره مینه لرم", fontFamily: '"Noto Sans Arabic", "Segoe UI", sans-serif', rtl: true },
  { id: 77, code: "sd", name: "Sindhi", phrase: "مان توسان پيار ڪريان ٿو", fontFamily: '"Noto Sans Arabic", "Segoe UI", sans-serif', rtl: true },
  { id: 78, code: "ug", name: "Uyghur", phrase: "مەن سىزنى سۆيىمەن", fontFamily: '"Noto Sans Arabic", "Segoe UI", sans-serif', rtl: true },
  { id: 79, code: "ckb", name: "Kurdish (Sorani)", phrase: "خۆشم دەوێیت", fontFamily: '"Noto Sans Arabic", "Segoe UI", sans-serif', rtl: true },
  { id: 80, code: "ku", name: "Kurdish (Kurmanji)", phrase: "Ez ji te hez dikim", fontFamily: SANS },
  { id: 81, code: "yi", name: "Yiddish", phrase: "איך האָב דיך ליב", fontFamily: '"Noto Sans Hebrew", "Segoe UI", sans-serif', rtl: true },
  { id: 82, code: "be", name: "Belarusian", phrase: "Я цябе кахаю", fontFamily: SERIF },
  { id: 83, code: "mk", name: "Macedonian", phrase: "Те сакам", fontFamily: SERIF },
  { id: 84, code: "ky", name: "Kyrgyz", phrase: "Мен сени сүйөм", fontFamily: SANS },
  { id: 85, code: "tg", name: "Tajik", phrase: "Ман туро дӯст медорам", fontFamily: SANS },
  { id: 86, code: "mn", name: "Mongolian", phrase: "Би чамд хайртай", fontFamily: SANS },
  { id: 87, code: "hu", name: "Hungarian", phrase: "Szeretlek", fontFamily: SERIF },
  { id: 88, code: "sk", name: "Slovak", phrase: "Ľúbim ťa", fontFamily: SERIF },
  { id: 89, code: "sl", name: "Slovenian", phrase: "Ljubim te", fontFamily: SERIF },
  { id: 90, code: "et", name: "Estonian", phrase: "Ma armastan sind", fontFamily: SANS },
  { id: 91, code: "lv", name: "Latvian", phrase: "Es tevi mīlu", fontFamily: SERIF },
  { id: 92, code: "lt", name: "Lithuanian", phrase: "Aš tave myliu", fontFamily: SERIF },
  { id: 93, code: "sq", name: "Albanian", phrase: "Të dua", fontFamily: SERIF },
  { id: 94, code: "mt", name: "Maltese", phrase: "Inħobbok", fontFamily: SANS },
  { id: 95, code: "lb", name: "Luxembourgish", phrase: "Ech hunn dech gär", fontFamily: SANS },
  { id: 96, code: "af", name: "Afrikaans", phrase: "Ek het jou lief", fontFamily: SERIF },
  { id: 97, code: "br", name: "Breton", phrase: "Da garout a ran", fontFamily: SERIF },
  { id: 98, code: "gl", name: "Galician", phrase: "Quérote", fontFamily: SERIF },
  { id: 99, code: "co", name: "Corsican", phrase: "Ti tengu caru", fontFamily: SERIF },
  { id: 100, code: "fy", name: "Frisian", phrase: "Ik hâld fan dy", fontFamily: SANS },
  { id: 101, code: "az", name: "Azerbaijani", phrase: "Mən səni sevirəm", fontFamily: SANS },
  { id: 102, code: "tk", name: "Turkmen", phrase: "Men seni söýýärin", fontFamily: SANS },
  { id: 103, code: "tt", name: "Tatar", phrase: "Мин сине яратам", fontFamily: SANS },
  { id: 104, code: "yo", name: "Yoruba", phrase: "Mo ni ife re", fontFamily: SANS },
  { id: 105, code: "ig", name: "Igbo", phrase: "A hụrụ m gị n'anya", fontFamily: SANS },
  { id: 106, code: "ha", name: "Hausa", phrase: "Ina son ki", fontFamily: SANS },
  { id: 107, code: "so", name: "Somali", phrase: "Waan ku jeclahay", fontFamily: SANS },
  { id: 108, code: "om", name: "Oromo", phrase: "Si jaalladha", fontFamily: SANS },
  { id: 109, code: "ti", name: "Tigrinya", phrase: "የፍቅረካ እየ", fontFamily: '"Noto Sans Ethiopic", "Nyala", sans-serif' },
  { id: 110, code: "mg", name: "Malagasy", phrase: "Tiako ianao", fontFamily: SANS },
  { id: 111, code: "xh", name: "Xhosa", phrase: "Ndiyakuthanda", fontFamily: SANS },
  { id: 112, code: "sn", name: "Shona", phrase: "Ndinokuda", fontFamily: SANS },
  { id: 113, code: "rw", name: "Kinyarwanda", phrase: "Ndagukunda", fontFamily: SANS },
  { id: 114, code: "lg", name: "Luganda", phrase: "Nkwagala", fontFamily: SANS },
  { id: 115, code: "ny", name: "Chichewa", phrase: "Ndikukonda", fontFamily: SANS },
  { id: 116, code: "ln", name: "Lingala", phrase: "Nalingi yo", fontFamily: SANS },
  { id: 117, code: "fj", name: "Fijian", phrase: "Au domoni iko", fontFamily: SANS },
];

export type TextAtlasMode = "hybrid" | "custom";

export interface AtlasPhraseSpec {
  id: number;
  name: string;
  phrase: string;
  fontFamily: string;
  fontStyle?: "normal" | "italic";
  fontWeight?: number;
  rtl?: boolean;
  isCustom?: boolean;
}

/**
 * Builds the phrase list for the 4096x4096 glyph atlas.
 * - "custom": user's custom phrase rendered across curated typographic variants + individual words so tight curves never blur.
 * - "hybrid": user's custom phrase emphasized alongside all 117 languages (using translatedPhrases when provided).
 */
export function buildPhraseSpecs(
  mode: TextAtlasMode,
  customText: string,
  translatedPhrases?: Record<number, string>
): AtlasPhraseSpec[] {
  const clean = customText.trim() || "I Love You";

  const variants: AtlasPhraseSpec[] = [
    { id: 1001, name: "Custom · Inter", phrase: clean, fontFamily: '"Inter", sans-serif', fontWeight: 500, isCustom: true },
    { id: 1002, name: "Custom · Serif", phrase: clean, fontFamily: SERIF, fontWeight: 500, isCustom: true },
    { id: 1003, name: "Custom · Italic", phrase: clean, fontFamily: '"Cormorant Garamond", Georgia, serif', fontStyle: "italic", fontWeight: 500, isCustom: true },
    { id: 1004, name: "Custom · Sans", phrase: clean, fontFamily: SANS, fontWeight: 500, isCustom: true },
  ];

  // Also add distinct individual words if multi-word so fine edge curves stay crisp
  const words = clean.split(/\s+/).filter((w) => w.length >= 2);
  if (words.length > 1) {
    const uniqueWords = Array.from(new Set(words));
    uniqueWords.forEach((w, idx) => {
      variants.push({
        id: 1100 + idx,
        name: `Word · ${w}`,
        phrase: w,
        fontFamily: idx % 2 === 0 ? SERIF : '"Inter", sans-serif',
        fontWeight: 500,
        isCustom: true,
      });
    });
  }

  if (mode === "custom") {
    return variants;
  }

  return [
    ...variants,
    ...LANGUAGES.map((l) => {
      const translated = translatedPhrases?.[l.id];
      const phrase = l.id === 1 ? clean : translated || l.phrase;
      return {
        ...l,
        phrase,
        fontWeight: 500,
        isCustom: l.id === 1,
      };
    }),
  ];
}
