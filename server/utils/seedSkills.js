const Skill = require('../models/Skill');

const STANDARD_SKILLS = [
  { name: 'React Development', category: 'Programming', aliases: ['react', 'reactjs', 'react.js'], emoji: '⚛️' },
  { name: 'JavaScript', category: 'Programming', aliases: ['js', 'es6', 'javascript (es6+)'], emoji: '💻' },
  { name: 'Python Programming', category: 'Programming', aliases: ['python', 'python3', 'python automation'], emoji: '🐍' },
  { name: 'Data Science', category: 'Programming', aliases: ['python & data science', 'ml', 'machine learning'], emoji: '📊' },
  { name: 'Node.js & Express', category: 'Programming', aliases: ['node', 'nodejs', 'express'], emoji: '🟢' },
  { name: 'DSA & C++', category: 'Programming', aliases: ['dsa', 'c++', 'competitive programming'], emoji: '⚡' },
  { name: 'Cloud & Docker', category: 'Programming', aliases: ['docker', 'devops', 'cloud & docker basics'], emoji: '☁️' },
  { name: 'UI Design & Figma', category: 'Design', aliases: ['ui design', 'figma', 'ui/ux design', 'figma prototyping'], emoji: '🎨' },
  { name: 'Graphic Design', category: 'Design', aliases: ['branding', 'illustration', 'brand identity'], emoji: '✏️' },
  { name: 'Acoustic Guitar', category: 'Music', aliases: ['guitar', 'fingerstyle', 'acoustic & electric guitar'], emoji: '🎸' },
  { name: 'Classical & Jazz Piano', category: 'Music', aliases: ['piano', 'keyboard', 'piano basics'], emoji: '🎹' },
  { name: 'Violin & Music Theory', category: 'Music', aliases: ['violin', 'music theory', 'ear training'], emoji: '🎻' },
  { name: 'Music Production', category: 'Music', aliases: ['ableton', 'beat making', 'sound design'], emoji: '🎚️' },
  { name: 'Spanish', category: 'Languages', aliases: ['conversational spanish', 'spanish (fluent)', 'dele prep'], emoji: '🌍' },
  { name: 'French', category: 'Languages', aliases: ['conversational french'], emoji: '🇫🇷' },
  { name: 'Public Speaking', category: 'Languages', aliases: ['pitching', 'public speaking & pitching'], emoji: '🎙️' },
  { name: 'Cooking & Baking', category: 'Cooking', aliases: ['cooking', 'italian cooking', 'french cooking', 'baking'], emoji: '🍳' },
  { name: 'Portrait Photography', category: 'Photography', aliases: ['photography', 'lightroom', 'street photography'], emoji: '📸' },
  { name: 'Growth & Content Marketing', category: 'Marketing', aliases: ['marketing', 'seo', 'copywriting'], emoji: '📈' },
  { name: 'Vinyasa Yoga & Mobility', category: 'Fitness', aliases: ['yoga', 'fitness', 'mindfulness', 'desk stretching'], emoji: '🧘' },
];

function slugifySkill(name) {
  return String(name)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function seedStandardSkills() {
  const operations = STANDARD_SKILLS.map((item) => {
    const standardizedId = slugifySkill(item.name);
    return {
      updateOne: {
        filter: { standardizedId },
        update: {
          $setOnInsert: {
            name: item.name,
            category: item.category,
            aliases: item.aliases.map((a) => a.toLowerCase()),
            standardizedId,
            emoji: item.emoji,
            isCustom: false,
          },
        },
        upsert: true,
      },
    };
  });

  if (operations.length > 0) {
    await Skill.bulkWrite(operations);
  }
}

module.exports = {
  STANDARD_SKILLS,
  slugifySkill,
  seedStandardSkills,
};
