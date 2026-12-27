// Eight local Microsoft Fluent Emoji for the original quick reactions.
// The protocol and the picker still use the Unicode grapheme.
const local=new Map(Object.entries({'👍':'thumbs_up','❤️':'red_heart','😂':'face_with_tears_of_joy','🔥':'fire','👀':'eyes','🎉':'party_popper','👏':'clapping_hands','👋':'waving_hand'}));
export function emojiArt(emoji,escape) {
  const file=local.get(emoji);
  return file?`<img class="vn-fluent" src="/vendor/fluent/${file}.svg" alt="${emoji}" decoding="async" draggable="false">`:escape(emoji);
}


// Only these checked-in assets can be addressed by message content.
export function animationAsset(emoji){
  const file=local.get(emoji);
  return file?'/vendor/fluent/once/'+file+'.webp':null;
}
