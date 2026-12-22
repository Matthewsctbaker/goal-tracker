// Content for the "Year in review" questionnaire shown under each year of the
// Twelve Month Goals. Same shape as LIFE_CONTENT, built per year so the prompts
// can name the year under review and the one ahead. `cats` is SEED_CATEGORIES.
window.RETRO_CONTENT = function (year, cats) {
  const next = year + 1;
  const pillars = (cats || []).map((c) => c.name);
  return {
    title: year + " in Review",
    intro: "Look back on " + year + " across your pillars: how you went, how fulfilled you feel, and whether your goals hit the mark. Then use what you learn to shape " + next + ".",
    howto: "Be honest, not harsh → recall specific moments → score it → name it → carry the lesson forward.",
    parts: [
      {
        title: "Part 1 — The Year That Was",
        sections: [
          {
            n: 1, title: "The Year in Chapters",
            primary: "Walk through " + year + " season by season. What defined each stretch?",
            subs: [
              "January to March: what were you focused on, and how did it feel?",
              "April to June: what changed, and what stayed the same?",
              "July to September: what was the defining moment?",
              "October to December: how are you finishing the year?",
            ],
            nameit: year + " in one word, and the feeling it leaves you with.",
          },
          {
            n: 2, title: "Highs and Lows",
            primary: "Recall the best moment of " + year + ". Walk through it.",
            subs: [
              "What are you proudest of this year, goal or not?",
              "When did you feel most alive?",
              "What was the hardest moment, and what got you through?",
              "If you could replay the year, what would you do differently?",
            ],
            nameit: "The biggest lesson " + year + " taught you.",
          },
        ],
      },
      {
        title: "Part 2 — The Pillars: How You Went",
        sections: [
          {
            n: 3, title: "Pillar Scorecard",
            primary: "For each pillar, score how fulfilled you feel out of 10, then say why that number.",
            subs: pillars.map((p) => p + ": score out of 10, and why?"),
            nameit: "Your strongest pillar, and the one that needs the most care.",
          },
          {
            n: 4, title: "Balance and Fulfilment",
            primary: "Step back and look at the whole year.",
            subs: [
              "Overall, how fulfilled do you feel about " + year + ", out of 10? What would have made it a 10?",
              "Which pillar got too much of your time and energy, and which got too little?",
              "Did the year line up with your values and your WHY from the My Why tab? Where did it drift?",
              "Who made your year better, and did you tell them?",
            ],
            nameit: "How " + year + " felt, in one sentence.",
          },
        ],
      },
      {
        title: "Part 3 — Did the Goals Hit the Mark?",
        sections: [
          {
            n: 5, title: "Goal Review",
            primary: "Look at your " + year + " goals and the scoreboard above. Which ones really mattered, hit or miss?",
            subs: [
              "Which goal are you proudest of hitting, and what made it work?",
              "Which miss stings most? Why did it slip: the goal, the plan or life?",
              "Which goals stopped mattering during the year, or didn't matter once you got there?",
              "What did you achieve that was never written down as a goal?",
              "Were your goals too big, too small or about right?",
            ],
            nameit: "What " + year + " taught you about how you set goals.",
          },
        ],
      },
      {
        title: "Part 4 — Shaping " + next,
        sections: [
          {
            n: 6, title: "Keep, Stop, Start",
            primary: "Based on everything above, what carries into " + next + "?",
            subs: [
              "Keep: what worked that you'll keep doing?",
              "Stop: what will you stop doing, or say no to?",
              "Start: what will you start doing?",
            ],
            nameit: "The one change that will matter most in " + next + ".",
          },
          {
            n: 7, title: "The Year Ahead",
            primary: "Picture 31 December " + next + ". It's been a brilliant year. What's true?",
            subs: [
              "Which pillar needs the most attention in " + next + ", and why?",
              "What's the one goal that would make everything else easier?",
              "What will you say no to, to make room for what matters?",
            ],
            nameit: "Your theme for " + next + ", in a word or phrase.",
          },
          {
            n: 8, title: "Goals for " + next,
            primary: "Draft a goal or two for each pillar. Make each one specific enough that you'll know by December whether you hit it.",
            subs: pillars.map((p) => p + ":"),
            nameit: "Your top 3–5 goals for " + next + ", one per line.",
          },
        ],
      },
    ],
    closing: "Bring it home: in a few lines, write what " + year + " meant to you and what " + next + " is for. When you're ready, add your top goals to the " + next + " tab.",
    closingPlaceholder: year + " was… " + next + " is for…",
    // Built live from your answers.
    liveSummary: {
      title: year + " at a glance → shaping " + next,
      intro: "This fills in as you answer, from the Name it boxes and a few key prompts below.",
      blocks: [
        { key: "s1_name", label: year + " in a word", empty: "Not written yet (Section 1).", style: "quote" },
        { key: "s4_q0", label: "Overall fulfilment", empty: "Not written yet (Section 4).", style: "text" },
        { key: "s7_name", label: "Your theme for " + next, empty: "Not written yet (Section 7).", style: "quote" },
        { key: "s8_name", label: "Top goals for " + next, empty: "Not written yet (Section 8).", style: "list" },
      ],
      extras: [
        { key: "s3_name", label: "Strongest pillar / needs care" },
        { key: "s5_name", label: "Goal-setting lesson" },
        { key: "s6_q0", label: "Keep" },
        { key: "s6_q1", label: "Stop" },
        { key: "s6_q2", label: "Start" },
      ],
    },
    wordbank: [
      { label: "Feelings", words: ["fulfilled", "proud", "grateful", "stretched", "steady", "alive", "drained", "scattered", "restless", "content", "stuck", "hopeful"] },
      { label: "Themes", words: ["growth", "rebuild", "focus", "adventure", "health", "family", "momentum", "simplify", "courage", "balance"] },
    ],
  };
};
