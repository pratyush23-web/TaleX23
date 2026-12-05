const Skill = require('../models/Skill');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { slugifySkill } = require('../utils/seedSkills');
const { escapeRegex } = require('../utils/validators');

/**
 * Resolve a skill name/id against the standardized Skill catalog,
 * or create a custom Skill entry when not found.
 */
async function resolveOrCreateSkill({ name, category = 'General', emoji = '✨', userId = null }) {
  const cleanedName = String(name || '').trim();
  if (!cleanedName) {
    throw new ApiError(400, 'Skill name is required');
  }

  const lower = cleanedName.toLowerCase();
  const slug = slugifySkill(cleanedName);

  const existing = await Skill.findOne({
    $or: [
      { standardizedId: slug },
      { name: new RegExp(`^${escapeRegex(cleanedName)}$`, 'i') },
      { aliases: lower },
    ],
  });

  if (existing) {
    return existing;
  }

  const created = await Skill.create({
    name: cleanedName,
    category: String(category || 'General').trim(),
    aliases: [lower],
    standardizedId: slug || `custom-${Date.now()}`,
    emoji: emoji || '✨',
    isCustom: true,
    createdBy: userId,
  });

  return created;
}

/**
 * GET /api/skills
 * List standardized and custom skills with optional ?category= and ?q= filters.
 */
const getSkills = asyncHandler(async (req, res) => {
  const { category, q } = req.query;
  const filter = {};

  if (category && category !== 'All') {
    filter.category = new RegExp(`^${escapeRegex(String(category).trim())}$`, 'i');
  }

  if (q && String(q).trim()) {
    const regex = new RegExp(escapeRegex(String(q).trim()), 'i');
    filter.$or = [{ name: regex }, { aliases: regex }, { category: regex }];
  }

  const skills = await Skill.find(filter).sort({ isCustom: 1, name: 1 }).lean();

  return sendSuccess(res, 200, 'Skills fetched successfully', {
    skills,
    count: skills.length,
  });
});

/**
 * POST /api/skills
 * Add a custom skill (or return existing standardized match).
 */
const createSkill = asyncHandler(async (req, res) => {
  const { name, category, aliases, emoji } = req.body;

  if (!name || !String(name).trim()) {
    throw new ApiError(400, 'Skill name is required');
  }

  const skill = await resolveOrCreateSkill({
    name,
    category,
    emoji,
    userId: req.user._id,
  });

  if (Array.isArray(aliases) && aliases.length > 0) {
    const normalizedAliases = aliases
      .map((a) => String(a).trim().toLowerCase())
      .filter(Boolean);
    const merged = Array.from(new Set([...(skill.aliases || []), ...normalizedAliases]));
    if (merged.length !== skill.aliases.length) {
      skill.aliases = merged;
      await skill.save();
    }
  }

  return sendSuccess(res, 201, 'Skill saved successfully', { skill });
});

module.exports = {
  resolveOrCreateSkill,
  getSkills,
  createSkill,
};
