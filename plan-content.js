// Content for the "Plan {year}" goal-setting questionnaire under each year of the
// Twelve Month Goals. Built per year; `cats` is SEED_CATEGORIES. Each pillar section
// also holds a goal builder that breaks a yearly goal into monthly or quarterly
// milestones, so progress is spread through the year instead of left to December.
window.PLAN_CONTENT = function (year, cats) {
  return {
    title: "Plan " + year + ": Set Your Goals",
    intro: "Start with what " + (year - 1) + " taught you and where you want to be on 31 December " + year + ", then work backwards. For each pillar, set the yearly goal and break it into milestones through the year, so you stay on track month by month instead of scrambling in December.",
    howto: "Read your " + (year - 1) + " learnings → picture the end of the year → set the yearly goal → spread it into milestones → add them to your " + year + " goals.",
    opening: {
      n: 1, title: "The Year Ahead",
      primary: "It's 31 December " + year + " and it's been a great year. What's true?",
      subs: [
        "What's the one goal that would make everything else easier?",
        "Which pillar needs the most attention this year, and why?",
        "What will you say no to, to make room for what matters?",
      ],
      nameit: "Your theme for " + year + ", in a word or phrase.",
    },
    pillars: (cats || []).map((c, i) => ({
      n: i + 2, id: c.id, title: c.name,
      primary: c.name + ": what does a win look like by 31 December " + year + "?",
      subs: [
        "Where are you now, honestly?",
        "Why does this matter to you? How does it connect to your values and your WHY?",
        "What got in the way last time, and what will you do differently?",
      ],
      nameit: "Your yearly goal for " + c.name + ", in one line.",
    })),
    closing: {
      n: (cats || []).length + 2, title: "Staying on Track",
      primary: "Goals slip quietly. Decide now how you'll keep them alive all year.",
      subs: [
        "When will you check in on your milestones each month? (For example, the first Sunday.)",
        "Who will you share your goals with, to keep you accountable?",
        "What will you do when a month goes off track?",
      ],
      nameit: "Your one-line promise to yourself for " + year + ".",
    },
  };
};
