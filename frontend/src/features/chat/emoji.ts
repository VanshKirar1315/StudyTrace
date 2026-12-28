// The device draws these, so they look like the rest of the person's phone or computer.
const groups: Record<string, string> = {
  Faces: '😀 grin|😄 smile happy|😂 laugh lol|🤣 rofl|😊 blush|🙂 ok|😉 wink|😍 love|🥰 hearts|😘 kiss|😎 cool|🤓 nerd study|🤔 think hmm|😐 neutral|🙄 eyeroll|😅 sweat|😴 sleep|🥱 yawn bored|😭 cry|😢 sad|🥲 tear|😡 angry|😤 frustrated|🤯 mind blown|😱 shock|🥳 party|🤝 deal',
  Hands: '👍 thumbs up yes|👎 thumbs down no|👏 clap|🙏 please thanks|💪 strong|👌 perfect|✌️ peace|🤞 luck|👋 hi bye|🙌 celebrate|☝️ point|👀 look',
  Study: '📚 books|📖 read|📝 notes write|✏️ pencil|💻 laptop code|🖥️ computer|🧠 brain|🎓 graduate|📅 calendar date|⏰ alarm time|⏳ wait|📈 progress chart|📌 pin|🔍 search|💡 idea|🧪 lab|🔌 circuit plug|🔋 battery|📎 clip',
  Things: '❤️ heart|💙 blue heart|✨ sparkle|🔥 fire streak|🎉 tada|🎯 target goal|✅ done check|❌ wrong|⚠️ warning|💯 hundred|🚀 rocket|⭐ star|🏆 trophy win|☕ coffee|🍕 pizza|🎧 music|🌙 night|☀️ morning sun',
}

export const emojiGroups = Object.entries(groups).map(([name, list]) => ({
  name,
  items: list.split('|').map((entry) => {
    const [emoji, ...words] = entry.split(' ')
    return { emoji, words: words.join(' ') }
  }),
}))

export const stickers = [
  { id: 'nice', emoji: '👏', text: 'Nice work!', colour: '#7fe3bd' },
  { id: 'done', emoji: '✅', text: 'Done!', colour: '#8ab4ff' },
  { id: 'focus', emoji: '🎯', text: 'Focus time', colour: '#c3b1ff' },
  { id: 'break', emoji: '☕', text: 'Break?', colour: '#ffba94' },
  { id: 'streak', emoji: '🔥', text: 'Keep the streak', colour: '#ff9cc0' },
  { id: 'help', emoji: '🆘', text: 'Help me', colour: '#ffd479' },
  { id: 'gm', emoji: '☀️', text: 'Good morning', colour: '#ffd479' },
  { id: 'gn', emoji: '🌙', text: 'Good night', colour: '#c3b1ff' },
]