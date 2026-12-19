// Original practice scenarios based on the Maharashtra Motor Vehicle Department question bank.
export type Sign = "stop" | "entry" | "yield" | "speed" | "parking" | "right";

export type Question = {
  sign?: Sign;
  prompt: string;
  choices: [string, string, string];
  correct: 0 | 1 | 2;
  explanation: string;
};

export const questions: Question[] = [
  {
    prompt: "A family is waiting at a zebra crossing. What should you do?",
    choices: ["Keep going until someone steps out", "Stop and let them cross", "Flash your lights and drive through"],
    correct: 1,
    explanation: "Give pedestrians priority at the crossing. Wait until everyone has crossed safely.",
  },
  {
    sign: "stop",
    prompt: "What does this sign mean?",
    choices: ["Come to a complete stop", "Slow down without stopping", "Avoid parking here"],
    correct: 0,
    explanation: "The eight-sided sign means STOP. Check for traffic before moving off.",
  },
  {
    prompt: "An oncoming van has started crossing a single-lane bridge. Where should you wait?",
    choices: ["Halfway across", "On the bridge with headlights on", "Before the entrance until the van clears it"],
    correct: 2,
    explanation: "Keep the narrow passage clear so the vehicle already crossing can exit.",
  },
  {
    prompt: "An ambulance approaches from behind with its siren on. How should you respond?",
    choices: ["Keep your lane and accelerate", "Move left when safe and let it pass", "Brake sharply in your lane"],
    correct: 1,
    explanation: "Check your mirrors and give the ambulance a clear path without sudden movements.",
  },
  {
    prompt: "A traffic officer waves you through a red light. Which instruction should you follow?",
    choices: ["The officer’s signal, after checking the way is clear", "The red light in all cases", "The driver behind you"],
    correct: 0,
    explanation: "An officer directing traffic takes priority over the signal at the junction.",
  },
  {
    prompt: "A car starts overtaking you on a clear road. What should you do?",
    choices: ["Speed up to finish the manoeuvre sooner", "Move towards the centre line", "Hold a steady course and let it pass"],
    correct: 2,
    explanation: "A predictable course helps the other driver pass safely. Avoid increasing speed.",
  },
  {
    prompt: "A motorcycle cuts in close ahead of you. How do you restore a safe gap?",
    choices: ["Follow closely until it speeds up", "Ease off the accelerator", "Immediately overtake it"],
    correct: 1,
    explanation: "Reducing speed creates space to react if the rider brakes.",
  },
  {
    sign: "entry",
    prompt: "What does this sign mean?",
    choices: ["No entry from this direction", "No parking along this street", "Give way before entering"],
    correct: 0,
    explanation: "The white bar on a red disc prohibits entry. Choose another route.",
  },
  {
    prompt: "You want to pass a cyclist, but oncoming traffic leaves very little room. What is safest?",
    choices: ["Sound the horn and squeeze past", "Pass as close as possible at low speed", "Wait until you can leave enough space"],
    correct: 2,
    explanation: "A cyclist may need to move sideways around a pothole. Allow room before passing.",
  },
  {
    sign: "yield",
    prompt: "What does this sign mean?",
    choices: ["Assume you have priority", "Give way and stop if necessary", "Stop only if a horn sounds"],
    correct: 1,
    explanation: "The inverted triangle means Give Way. Wait for a safe gap in priority traffic.",
  },
  {
    sign: "speed",
    prompt: "What does this sign mean?",
    choices: ["Maintain exactly 40 km/h", "Minimum speed 40 km/h", "Maximum speed 40 km/h"],
    correct: 2,
    explanation: "A speed inside a red ring sets the upper limit. Conditions may require a lower speed.",
  },
  {
    sign: "parking",
    prompt: "What does this sign mean?",
    choices: ["No parking", "Reserved parking", "No entry"],
    correct: 0,
    explanation: "A single diagonal red bar on a blue circle prohibits parking.",
  },
  {
    sign: "right",
    prompt: "What does this sign mean?",
    choices: ["Right turn prohibited", "Turn right", "Sharp bend ahead"],
    correct: 1,
    explanation: "The white arrow on a blue circle gives a compulsory direction.",
  },
  {
    prompt: "How long is an Indian learner’s licence valid from its issue date?",
    choices: ["30 days", "One year", "Six months"],
    correct: 2,
    explanation: "A learner’s licence is valid for six months from issue.",
  },
  {
    prompt: "On an ordinary two-way road in India, which side should you drive on?",
    choices: ["Left", "Right", "Either side if the road looks clear"],
    correct: 0,
    explanation: "India follows left-hand traffic. Keep left when meeting oncoming vehicles.",
  },
  {
    prompt: "You miss your turn on a one-way street. What should you do?",
    choices: ["Reverse along the kerb", "Continue to a permitted turn", "Turn around if the street is empty"],
    correct: 1,
    explanation: "Follow the permitted direction even when traffic is light.",
  },
  {
    prompt: "At an uncontrolled junction of equal roads, which approaching vehicle has priority?",
    choices: ["The larger vehicle", "The vehicle on your left", "The vehicle on your right"],
    correct: 2,
    explanation: "At an equal junction without signals or priority signs, yield to traffic from the right.",
  },
  {
    prompt: "Which place should you choose to park near a busy market?",
    choices: ["A marked public parking bay", "The footpath", "A pedestrian crossing"],
    correct: 0,
    explanation: "Park in a permitted space and keep walking routes and crossings clear.",
  },
  {
    prompt: "A friend calls while you are driving. How should you take a handheld call?",
    choices: ["While waiting at a red light", "After parking safely in a permitted place", "While driving slowly"],
    correct: 1,
    explanation: "Park safely before handling a phone so your attention stays on the road while driving.",
  },
  {
    prompt: "On a straight two-way road, which side do you normally use to overtake a moving car?",
    choices: ["The left shoulder", "Either side", "The right, when permitted and safe"],
    correct: 2,
    explanation: "Normally pass on the right after checking visibility, markings and traffic.",
  },
];

export const total = 15;
export const passMark = 9;
export const seconds = 30;

function shuffle<T>(items: T[]) {
  const pool = [...items];
  return items.map(() => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]!);
}

export function createPaper() {
  const signs = shuffle(questions.filter(q => q.sign)).slice(0, 4);
  const rules = shuffle(questions.filter(q => !q.sign)).slice(0, total - signs.length);
  return shuffle([...signs, ...rules]);
}

export type Attempt = { paper: Question[]; answers: (number | null)[]; deadline: number };
export const duration = seconds * 1000;

// Account for elapsed questions even when a background tab throttles timers.
export function advance(attempt: Attempt, now: number, choice?: number): Attempt {
  const { paper, answers, deadline } = attempt;
  if (answers.length >= paper.length) return attempt;
  if (now >= deadline) {
    const missed = Math.min(paper.length - answers.length, 1 + Math.floor((now - deadline) / duration));
    return { paper, answers: answers.concat(Array(missed).fill(null)), deadline: deadline + missed * duration };
  }
  if (choice === undefined) return attempt;
  return { paper, answers: [...answers, choice], deadline: now + duration };
}
