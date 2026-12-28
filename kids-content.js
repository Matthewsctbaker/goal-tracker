// Kid-friendly versions (for about age 10) of the My Why, Year in Review and Plan
// questionnaires. Same shapes and section numbers as LIFE_CONTENT, RETRO_CONTENT and
// PLAN_CONTENT, so the planner can still pull last year's review into next year's plan.
// No personal answers live here: they are stored privately in Firebase.

// Friendlier names for the pillars in question text (the app's pillar names stay the same).
window.KID_PILLAR_NAMES = {
  personal: "Fun and learning new things",
  financial: "Money",
  career: "School and skills",
  achievements: "Big achievements",
  fitness: "Sport and staying healthy",
};
const kidName = (c) => (window.KID_PILLAR_NAMES[c.id] || c.name);

window.KIDS_LIFE_CONTENT = {
  title: "What Is My Why?",
  intro: "This is all about you: the times you've felt happy, brave and proud, the people you love, and what makes you, you. There are no wrong answers. Take your time, do a little bit at a time, and it's OK to ask a grown-up to help you write.",
  howto: "Think of a real time it happened → remember how it felt → name it in one word.",
  parts: [
    {
      title: "Part 1 — My Story So Far",
      sections: [
        {
          n: 1, title: "My Life in Chapters",
          primary: "If your life was a book, what would each chapter be called?",
          subs: [
            "When you were little (before school): what's something you remember or have been told about?",
            "Starting school: what's a memory that makes you smile?",
            "Right now: what's the best thing about being your age?",
          ],
          nameit: "A title for the chapter you're in right now.",
        },
        {
          n: 2, title: "My Happiest Times",
          primary: "Think of the best day you've ever had. What happened?",
          subs: [
            "When did you laugh so much your tummy hurt? Who were you with?",
            "Where's the place you feel the happiest?",
            "What's a time you made someone else really happy?",
          ],
          nameit: "One word for how your happiest times feel.",
        },
        {
          n: 3, title: "When Things Were Hard",
          primary: "Think of a time something was hard, sad or scary. What happened?",
          subs: [
            "What helped you feel better?",
            "Who helped you, and what did they do?",
            "What's something hard you kept trying at until you got it?",
          ],
          nameit: "What helps you most when things get tough.",
        },
      ],
    },
    {
      title: "Part 2 — Me Right Now",
      sections: [
        {
          n: 4, title: "What Matters to Me",
          primary: "Think of a time you did the right thing, even though it was hard. What did you do?",
          subs: [
            "What makes you feel really cross when you see it happen? Why?",
            "If you made the rules at home or at school, what's one rule you'd make?",
            "What's something you'd never do, even if everyone else was doing it?",
          ],
          nameit: "3 words for what matters most to you, separated by commas (like kind, brave, fun).",
        },
        {
          n: 5, title: "My Special People",
          primary: "Who are the people who make you feel loved? What do they do?",
          subs: [
            "Who believes in you, and how can you tell?",
            "What's a time you were a really good friend?",
            "Who do you feel most like yourself around?",
          ],
          nameit: "What kind of friend you are at your best.",
        },
        {
          n: 6, title: "What I Love Doing",
          primary: "What do you love doing so much that you forget what time it is?",
          subs: [
            "What would you do all day if you could choose anything?",
            "What makes you feel full of energy?",
            "What makes you feel tired or bored?",
          ],
          nameit: "Your top 3 favourite things to do.",
        },
        {
          n: 7, title: "What I'm Good At",
          primary: "What are you really good at? Think of a time you were proud of yourself.",
          subs: [
            "What do your friends or family ask you to help with?",
            "What's something you're still learning and want to get better at?",
            "Ask someone in your family: \"What do you like most about me?\" Write down what they say.",
          ],
          nameit: "Your 3 superpowers.",
        },
        {
          n: 8, id: 14, title: "My Crew",
          primary: "Who are the friends you get along with straight away?",
          subs: [
            "What do you like doing together?",
            "What makes someone a good friend to you?",
            "Is there someone new you'd like to be friends with?",
          ],
          nameit: "What makes your crew special.",
        },
      ],
    },
    {
      title: "Part 3 — Growing Up",
      sections: [
        {
          n: 9, id: 8, title: "When I'm Older",
          primary: "Imagine a perfect Saturday when you're 15. What do you do from when you wake up to bedtime?",
          subs: [
            "Who's with you, and where are you?",
            "What can you do then that you can't do yet?",
            "What would 15-year-old you want to tell you right now?",
          ],
          nameit: "One sentence about the person you want to grow into.",
        },
        {
          n: 10, id: 9, title: "Making a Difference",
          primary: "When you're a grown-up, what do you hope people say about you?",
          subs: [
            "Who would you like to help, and how?",
            "What's something you'd like to make, start or change in the world?",
            "What kind thing could you do even if nobody knew it was you?",
          ],
          nameit: "The difference you want to make.",
        },
      ],
    },
    {
      title: "Part 4 — My Why",
      sections: [
        {
          n: 11, id: 10, title: "My Why",
          primary: "Look back at all your \"Name it\" answers. What keeps coming up?",
          subs: [
            "When do you feel most like you?",
            "What makes you feel proud and happy inside?",
            "Which of your answers feels the most like you?",
          ],
          nameit: "Your WHY: \"I want to … so that …\" (for example: I want to make people laugh so that everyone feels happy and included).",
        },
        {
          n: 12, id: 11, title: "What I Do",
          primary: "What can you do every day, or every week, to live your WHY?",
          subs: [
            "Who could you help with it?",
            "When did you last do something that felt like your WHY?",
          ],
          nameit: "One thing you'll do to live your WHY.",
        },
        {
          n: 13, id: 12, title: "My Big Dream",
          primary: "If everything went brilliantly, what would your life look like when you're grown up?",
          subs: [
            "What would you be doing?",
            "Who would be with you?",
          ],
          nameit: "Your big dream, in one sentence.",
        },
        {
          n: 14, id: 13, title: "My Rules for Me",
          primary: "What rules would help you be your best self?",
          subs: [
            "What's something you always want to say yes to?",
            "What's something you want to say no to?",
            "Which of your superpowers from Section 7 do you want to use more?",
          ],
          nameit: "3 rules for being your best self, like \"I always…\" or \"I never…\".",
        },
      ],
    },
  ],
  closing: "Bring it all together: write your 3 words for what matters most (Section 4) and your WHY (Section 11). Then read your WHY to someone in your family and ask: \"Does that sound like me?\"",
  liveSummary: {
    title: "My WHY at a glance",
    intro: "This fills in as you go, from your \"Name it\" answers.",
    blocks: [
      { key: "s4_name", style: "chips", label: "What matters most to me", empty: "Not written yet. Pick 3 words in Section 4, separated by commas." },
      { key: "s10_name", style: "quote", label: "My WHY", empty: "Not written yet. Write it in Section 11: \"I want to … so that …\"" },
    ],
    extras: [
      { key: "s7_name", label: "My superpowers" },
      { key: "s13_name", label: "My rules for me" },
      { key: "s12_name", label: "My big dream" },
    ],
  },
  closingPlaceholder: "What matters most to me: … My WHY: I want to … so that …",
  wordbank: [
    { label: "What matters", words: ["kind", "brave", "fun", "family", "friends", "honest", "helpful", "creative", "curious", "fair", "strong", "caring"] },
    { label: "Feelings", words: ["happy", "proud", "excited", "calm", "safe", "loved", "silly", "nervous", "sad", "cross", "brave", "free"] },
    { label: "Doing words", words: ["make", "help", "explore", "create", "play", "learn", "build", "share", "lead", "teach"] },
  ],
};

window.KIDS_RETRO_CONTENT = function (year, cats) {
  const next = year + 1;
  return {
    title: "My " + year + " Review",
    intro: "Let's look back at " + year + ": the fun bits, the hard bits, and how your goals went. Then use what you learned to make " + next + " even better.",
    howto: "Remember a real moment → think about how it felt → name it → use it for next year.",
    parts: [
      {
        title: "Part 1 — My Year",
        sections: [
          {
            n: 1, title: "My Year in Seasons",
            primary: "Think back through " + year + ". What happened in each part of the year?",
            subs: [
              "Summer holidays and the start of the year: what did you do?",
              "Autumn: what's something you remember?",
              "Winter: what was happening?",
              "Spring and the end of the year: what's been the best bit lately?",
            ],
            nameit: year + " in one word.",
          },
          {
            n: 2, title: "Best Bits and Tough Bits",
            primary: "What was the best day of " + year + "? What happened?",
            subs: [
              "What are you most proud of this year?",
              "When did you have the most fun?",
              "What was the hardest part of the year, and what helped?",
              "If you could do the year again, what would you change?",
            ],
            nameit: "The biggest thing you learned this year.",
          },
        ],
      },
      {
        title: "Part 2 — How Did I Go?",
        sections: [
          {
            n: 3, title: "My Scores",
            primary: "Give each part of your life a score out of 10. Why that number?",
            subs: (cats || []).map((c) => kidName(c) + ": score out of 10, and why?"),
            nameit: "Which part went best, and which needs more love next year?",
          },
          {
            n: 4, title: "How I Feel About the Year",
            primary: "Think about the whole year.",
            subs: [
              "How happy are you with " + year + ", out of 10? What would make it a 10?",
              "What did you spend lots of time on? What did you wish you had more time for?",
              "Did you live your WHY this year? When?",
              "Who made your year better? Did you say thank you?",
            ],
            nameit: "How " + year + " felt, in one sentence.",
          },
        ],
      },
      {
        title: "Part 3 — My Goals",
        sections: [
          {
            n: 5, title: "Did I Reach My Goals?",
            primary: "Look at your " + year + " goals and the scoreboard at the top. How did they go?",
            subs: [
              "Which goal are you proudest of reaching? What helped you do it?",
              "Which goal didn't happen? Why do you think it didn't?",
              "Did any goals stop feeling important?",
              "What did you do that wasn't even a goal, but you're proud of?",
              "Were your goals too big, too small, or just right?",
            ],
            nameit: "What you learned about setting goals.",
          },
        ],
      },
      {
        title: "Part 4 — Getting Ready for " + next,
        sections: [
          {
            n: 6, title: "Keep, Stop, Start",
            primary: "What will you bring into " + next + "?",
            subs: [
              "Keep: what worked well that you'll keep doing?",
              "Stop: what will you stop doing?",
              "Start: what new thing will you start?",
            ],
            nameit: "The one change that will make the biggest difference in " + next + ".",
          },
          {
            n: 7, title: "Next Year",
            primary: "Imagine it's the end of " + next + " and it's been your best year ever. What happened?",
            subs: [
              "Which part of your life do you want to focus on most?",
              "What's the one goal that would make you the proudest?",
              "What will you spend less time on, to make room for what matters?",
            ],
            nameit: "A word or theme for " + next + ".",
          },
          {
            n: 8, title: "Goal Ideas for " + next,
            primary: "Write a goal idea or two for each part of your life. Make it something you'll know you've done, like \"Go to the beach 5 times\".",
            subs: (cats || []).map((c) => kidName(c) + ":"),
            nameit: "Your top 3 goals for " + next + ", one on each line.",
          },
        ],
      },
    ],
    closing: "Finish up: write a few lines about what " + year + " meant to you and what you're excited about for " + next + ". Then open Plan " + next + " to turn your goal ideas into a plan.",
    closingPlaceholder: year + " was… In " + next + " I'm excited to…",
    liveSummary: {
      title: "My " + year + " at a glance",
      intro: "This fills in as you answer.",
      blocks: [
        { key: "s1_name", label: year + " in a word", empty: "Not written yet (Section 1).", style: "quote" },
        { key: "s4_q0", label: "How happy I am with the year", empty: "Not written yet (Section 4).", style: "text" },
        { key: "s7_name", label: "My theme for " + next, empty: "Not written yet (Section 7).", style: "quote" },
        { key: "s8_name", label: "Top goals for " + next, empty: "Not written yet (Section 8).", style: "list" },
      ],
      extras: [
        { key: "s3_name", label: "Went best / needs more love" },
        { key: "s5_name", label: "What I learned about goals" },
        { key: "s6_q0", label: "Keep" },
        { key: "s6_q1", label: "Stop" },
        { key: "s6_q2", label: "Start" },
      ],
    },
    wordbank: [
      { label: "Feelings", words: ["happy", "proud", "excited", "brave", "grateful", "busy", "tired", "calm", "silly", "nervous", "sad", "loved"] },
      { label: "Theme words", words: ["adventure", "friends", "family", "brave", "try new things", "kindness", "fun", "focus", "growing", "explore"] },
    ],
  };
};

window.KIDS_PLAN_CONTENT = function (year, cats) {
  return {
    title: "Plan " + year + ": My Goals",
    intro: "Let's plan your " + year + "! First look at what you learned last year. Then, for each part of your life, pick a goal and break it into small steps through the year, so you're not rushing to do it all in December.",
    howto: "Look at last year → dream about the end of " + year + " → pick a goal → split it into steps → add them to your " + year + " goals.",
    opening: {
      n: 1, title: "My Big Year",
      primary: "Imagine it's the end of " + year + " and it's been the best year ever. What happened?",
      subs: [
        "What's the one goal that would make you the proudest?",
        "Which part of your life do you want to focus on most?",
        "What will you spend less time on, to make room for your goals?",
      ],
      nameit: "A word or theme for " + year + ".",
    },
    pillars: (cats || []).map((c, i) => ({
      n: i + 2, id: c.id, title: kidName(c),
      primary: kidName(c) + ": what would be awesome to have done by the end of " + year + "?",
      subs: [
        "How are you going with this right now?",
        "Why does this goal matter to you?",
        "What got in the way last time, and what will you do differently?",
      ],
      nameit: "Your goal for " + kidName(c) + ", in one line.",
    })),
    closing: {
      n: (cats || []).length + 2, title: "Staying on Track",
      primary: "How will you remember your goals all year?",
      subs: [
        "When will you check your goals each month? (For example, the first Sunday with Dad.)",
        "Who will you tell about your goals, to help cheer you on?",
        "What will you do if you fall behind one month?",
      ],
      nameit: "Your promise to yourself for " + year + ".",
    },
  };
};
