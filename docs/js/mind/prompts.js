// The question on today's page. It fits the place you work that day (places.js) and the part of the day: before or early in a shift it looks
// ahead, later it looks back. A new one every day; with the lists below the same one takes weeks to come round. Questions are about you,
// never about a patient. An unknown place gets the neutral ones. Pure.
const PLACE = {
  // overtime: a small first aid clinic where visitors come in
  visit: ['What did the visitors bring in today: laughs, blisters or drama?', 'Quiet clinic or a stream of people today?', 'What was going on outside while you kept the clinic?', 'Which visitor would you tell a friend about, without the details?', 'What did the quiet minutes go to today?', 'Who was good company in the clinic today?',
    'Is there something this clinic should have had today and did not?', 'What is the funniest reason someone walked in today?', 'What did you see or hear of the event from where you sat?', 'Would you take this place again? Say why.', 'What made someone leave your clinic happier than they came?', 'What is one small thing you fixed today that made somebody’s visit?'],
  // the villages: the people who live and work there
  village: ['Who from the village stayed in your head today?', 'What do the workers here teach you that a book does not?', 'Which conversation today needed more hands than words?', 'What was the village like today: calm, tired or lively?', 'What did someone thank you for today?', 'What would make this clinic easier for the people who come to it?',
    'Which language did you need most today, and how did it go?', 'What did you notice on the way in or out of the village?', 'Who kept the clinic running today?', 'What did you explain well today?'],
  // the offices: the people who work there
  office: ['What was the mood in the building today?', 'What do people at desks come in with these days?', 'Was today more talking or more treating?', 'What did the slow hours go to?', 'Who dropped by today just to say hi?', 'What would you change about the office clinic if it were yours?', 'Which small talk was worth having today?', 'What did you get done today that nobody will notice?'],
  er: ['Which moment of the ER today would you like to keep?', 'What did you decide fast today, and how does it feel now?', 'Who had your back in the ER today?', 'What do you want to read up on after today?', 'What stayed calm today because of you?', 'What can you put down now that the shift is over?', 'What did the team do well today?', 'Which part of today was harder than it looked?'],
};
const AHEAD = ['What would make today a good shift?', 'What are you looking forward to after work today?', 'How did you sleep, and how does the day look from here?', 'What is one thing you want to do for yourself today?', 'Who are you glad to be working with today?', 'What would you like to have learned by tonight?', 'What can wait until tomorrow?', 'What is the first good thing about this morning?'];
const SHIFT = ['One thing that went well today, and one you would do differently?', 'What is still on your mind from today’s shift?', 'What gave you energy today, and what took it?', 'What made you laugh today?', 'What did you learn today that you want to keep?', 'When was today at its best?', 'What are you proud of from today?', 'What would you tell yourself this morning, knowing how the day went?', 'What do you want the rest of the evening to feel like?', 'Who deserves a thank you from you today?', 'If today were a chapter, what would it be called?', 'What did today cost you, and what did it give back?'];
const LIST = {
  postnight: ['You are coming off a night. How did it go, and how do you feel now?', 'One thing you handled well last night, and one to let go of before you sleep?', 'What did the night have that a day never has?', 'What will you do with the hours after you wake up?', 'Who made the night shorter?', 'What was the strangest hour of the night?'],
  'first-night': ['Your nights start tonight. What do you want to sort out before then?', 'What would make these nights easier on you?', 'What are you taking with you tonight: food, music, a book?', 'How do you want to spend the hours before tonight?'],
  night: ['How are you holding up between the nights: sleep, food, mood?', 'What keeps you going tonight?', 'What do you hear when it is quiet at night?', 'What will you do first when the nights are over?', 'Who is awake with you tonight?', 'What thought only comes at this hour?'],
  evening: ['What did the hours before the shift hold today?', 'How is the evening treating you?', 'What do you want to do with tomorrow morning?', 'What was the best part of today before work?', 'What is the evening crowd like today?'],
  beforeNights: ['Your nights start tomorrow. How do you want to spend today?', 'Last free day before the nights: what would feel like rest?', 'What do you want to have done before the nights begin?'],
  off: ['A day off. What would make it feel like rest?', 'What did you do today just because you wanted to?', 'Who would you like to see today?', 'What have you been meaning to try?', 'What is the best thing you ate, read, played or heard today?', 'What does a good evening look like tonight?', 'Where did today take you?', 'What are you curious about right now?', 'What felt easy today?', 'What did you not do today, and are glad about?', 'Which song fits today?', 'What would you do again tomorrow?', 'What did you say yes to today?', 'What is on your mind that has nothing to do with work?'],
  leave: ['You are on leave. What do you notice now that work has stopped?', 'What would you like to remember from this leave?', 'What did today have that a work day never has?', 'Where are you right now, and what does it look like?', 'What do you want more of when you go back?'],
  unknown: ['What is on your mind?', 'How was today, really?', 'What was the best moment of today?', 'What do you want to remember from today?', 'What took more room in your head than it deserved?', 'What are you looking forward to?', 'Who crossed your mind today?', 'What would make tomorrow easier?'],
};
/** Every question for a kind of day, the ones about the place first. at: minutes of the day; start/end: the shift's. */
export function questions(kind, { place = '', at = 1200, start = null } = {}) {
  if (kind === 'day' && at < (start ?? 480) + 180) return AHEAD;
  if (kind === 'day') { const own = PLACE[place] || [], out = []; for (let i = 0; i < Math.max(own.length, SHIFT.length); i++) out.push(...[own[i], SHIFT[i]].filter(Boolean)); return out; }
  return LIST[kind] || LIST.unknown;
}
/** The one for this date; `more` steps on ("Another question"). */
export function question(kind, o = {}, date = new Date(), more = 0) { const l = questions(kind, o), day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 864e5); return l[(day + more) % l.length]; }
export const ALL = [...Object.values(PLACE), AHEAD, SHIFT, ...Object.values(LIST)].flat();
