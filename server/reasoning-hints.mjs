// Hints deliberately never reproduce authored exact-answer/next-location hints.
// Use only the general form of a task and evidence already projected to a player.
// No clues, saved hint counters, price/score, or case answers are rewritten.
export function reasoningLegacyHints(act,requested){
 const count=Math.max(0,Math.min(3,Number.isInteger(requested)?requested:0,Array.isArray(act.hints)?act.hints.length:0));
 const labels=Array.isArray(act.fields)?act.fields.filter(x=>typeof x==='string').join(' ').toLowerCase():'';
 const order=/order|slots?|sequence|route|first|last/.test(labels);
 const role=/role|truth|liar|who|person|suspect/.test(labels);
 const prompts=order?[
  'Start with the relationships that must hold. Separate a fixed position from something that only comes before or after another.',
  'Test your possible arrangements against each independent observation. One incompatible relationship is enough to reject an arrangement.',
  'Look again at your least certain placement. Is it forced by the evidence, or only consistent with one possibility?'
 ]:role?[
  'Distinguish what each person actually observed from what they inferred. Consider at least two explanations.',
  'Check a statement against an independent observation before treating it as established. A disagreement can have more than one explanation.',
  'Try to disprove your current theory with a fact that would have to be true if your theory were correct.'
 ]:[
  'Separate facts you observed from guesses. What follows necessarily from the facts?',
  'Compare independent observations, not just repeated versions of the same claim.',
  'Try a different plausible explanation and reject it only when a specific established fact conflicts with it.'
 ];
 return prompts.slice(0,count);
}
export function murderReasoningPrompt(room){
 const s=room?.story;if(!s)return 'Separate observation from assumption and look for independent support.';
 if(s.closed)return 'Review which independent observations made your explanation stronger.';
 const acquired=Array.isArray(s.records)?s.records:[],formed=new Set((s.conclusions??[]).filter(x=>x.formed).map(x=>x.id));
 // Only use the caller's projected, acquired records; never examine hidden data.
 if(!acquired.length)return 'Begin with what can be observed directly. Record what you actually see before deciding what it means.';
 if(!room.solo&&acquired.some(x=>!x.shared))return 'Compare your observations with your partner. Share what you recorded before trying to establish a joint inference.';
 if(!formed.has('window'))return 'Separate independently recorded times from estimates. What interval can the observations establish, rather than an exact moment you cannot prove?';
 if(!formed.has('access-window'))return 'Compare the timing relationships in your acquired observations. Do the same events fit inside the interval you established?';
 if(!formed.has('presence'))return 'An associated object or entry does not necessarily identify the person involved. Is the interpretation independently corroborated?';
 if(!formed.has('alibi'))return 'A statement may be wrong for reasons other than guilt. Which established fact contradicts it, and what is still unproved?';
 if(!formed.has('motive'))return 'Distinguish a genuine disagreement from a reason supported by independent material. Which explanation accounts for the observations?';
 return 'Try to disprove your preferred theory using the strongest established observations. Does a different explanation account for them equally well?';
}
export function withMurderReasoningHint(room){return {...room,story:{...room.story,reasoningHint:murderReasoningPrompt(room)}};}
