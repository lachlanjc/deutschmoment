export interface DailySpeakingPrompt {
  german: string
  english: string
}

export const DAILY_SPEAKING_PROMPTS: ReadonlyArray<DailySpeakingPrompt> = [
  {
    german: 'Was war heute dein bester Moment, und warum?',
    english: 'What was your best moment today, and why?',
  },
  {
    german: 'Erzähl von einem Gespräch, das dir im Kopf geblieben ist.',
    english: 'Talk about a conversation that stayed on your mind.',
  },
  {
    german: 'Woran arbeitest du gerade, und was lief dabei gut oder schwierig?',
    english:
      'What are you working on right now, and what went well or felt tricky?',
  },
  {
    german:
      'Was hast du heute gegessen oder gekocht? Würdest du es wieder machen?',
    english:
      'What did you eat or cook today? Would you make or order it again?',
  },
  {
    german: 'Worauf freust du dich in den nächsten Tagen am meisten?',
    english: 'What are you looking forward to most over the next few days?',
  },
  {
    german: 'Gab es heute eine kleine Überraschung oder Planänderung?',
    english: 'Was there a small surprise or change of plans today?',
  },
  {
    german: 'Wie würdest du deine Stimmung heute mit drei Wörtern beschreiben?',
    english: 'How would you describe your mood today in three words?',
  },
  {
    german: 'Was hast du diese Woche Neues gelernt oder ausprobiert?',
    english: 'What is something new you learned or tried this week?',
  },
  {
    german: 'Wie sah dein Morgen von dem Aufwachen bis zum Mittag aus?',
    english: 'How did your morning look from waking up until noon?',
  },
  {
    german: 'Welcher Ort in deiner Stadt gefällt dir besonders gut?',
    english: 'Which place in your city do you especially enjoy visiting?',
  },
  {
    german: 'Welche Gewohnheit hilft dir im Alltag gerade am meisten?',
    english: 'Which habit is helping you most in everyday life right now?',
  },
  {
    german: 'Was steht morgen auf deinem Plan, und wie bereitest du dich vor?',
    english: 'What is on your schedule tomorrow, and how are you preparing?',
  },
  {
    german:
      'Beschreibe ein Buch, einen Artikel oder ein Video von dieser Woche.',
    english: 'Describe a book, article, or video from this week.',
  },
  {
    german:
      'Wenn du heute noch zwei freie Stunden hättest, was würdest du tun?',
    english: 'If you had two extra free hours today, what would you do?',
  },
  {
    german:
      'Wofür bist du heute dankbar, auch wenn es nur eine Kleinigkeit ist?',
    english: 'What are you grateful for today, even if it is something small?',
  },
  {
    german:
      'Welches deutsche Wort oder welche Redewendung fällt dir noch schwer?',
    english: 'Which German word or expression still trips you up?',
  },
  {
    german:
      'Erzähl von einem typischen Wochenende, so wie du es am liebsten magst.',
    english: 'Describe your favorite kind of typical weekend.',
  },
  {
    german: 'Was hat dich in letzter Zeit zum Lachen gebracht?',
    english: 'What has made you laugh recently?',
  },
  {
    german: 'Welches Ziel möchtest du bis zum Ende dieses Monats erreichen?',
    english: 'What goal would you like to reach by the end of this month?',
  },
  {
    german: 'Wie war das Wetter heute, und hat es deine Pläne beeinflusst?',
    english: 'How was the weather today, and did it affect your plans?',
  },
  {
    german: 'Erkläre einem Freund kurz, was dich diese Woche beschäftigt hat.',
    english: 'Briefly tell a friend what kept you busy this week.',
  },
]

function hashDateString(dateStr: string): number {
  let hash = 0
  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash * 31 + dateStr.charCodeAt(i)) >>> 0
  }
  return hash
}

/**
 * Picks a deterministic daily speaking prompt for `dateStr`, cycling cleanly via `offset`.
 */
export function getDailySpeakingPrompt(
  dateStr: string,
  offset = 0,
): DailySpeakingPrompt {
  const total = DAILY_SPEAKING_PROMPTS.length
  const base = hashDateString(dateStr)
  const idx = (((base + Math.trunc(offset)) % total) + total) % total
  return DAILY_SPEAKING_PROMPTS[idx]
}
