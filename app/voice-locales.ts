export const languages = {
  hi: ['हिन्दी · Hinglish', 'Hindi', 'हाँ', 'नहीं'],
  en: ['English', 'English', 'yes', 'no'],
  te: ['తెలుగు', 'Telugu', 'అవును', 'కాదు'],
  ta: ['தமிழ்', 'Tamil', 'ஆம்', 'இல்லை'],
  kn: ['ಕನ್ನಡ', 'Kannada', 'ಹೌದು', 'ಇಲ್ಲ'],
  ml: ['മലയാളം', 'Malayalam', 'അതെ', 'ഇല്ല'],
  bn: ['বাংলা', 'Bengali', 'হ্যাঁ', 'না'],
  mr: ['मराठी', 'Marathi', 'हो', 'नाही'],
  gu: ['ગુજરાતી', 'Gujarati', 'હા', 'ના'],
  pa: ['ਪੰਜਾਬੀ', 'Punjabi', 'ਹਾਂ', 'ਨਹੀਂ'],
  od: ['ଓଡ଼ିଆ', 'Odia', 'ହଁ', 'ନା'],
} as const
export type Language = keyof typeof languages
export const languageCodes = Object.keys(languages) as Language[]
export const replyLanguages = ['Hinglish', ...languageCodes.map(code => languages[code][1]), 'Other']
export const languageOf = (code: string | null): Language =>
  code && Object.hasOwn(languages, code) ? code as Language : 'hi'

export const isLanguage = (code: unknown): code is Language =>
  typeof code === 'string' && Object.hasOwn(languages, code)
export const replyCode = (label: string) =>
  languageCodes.find(code => languages[code][1] === label)
